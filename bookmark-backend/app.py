import os
from datetime import timedelta
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup
from flask import Flask, jsonify, request, session
from flask_cors import CORS
from flask_migrate import Migrate
from flask_session import Session
from sqlalchemy import or_
from werkzeug.security import check_password_hash, generate_password_hash

from helpers import login_required
from models import Bookmark, Collection, User, db

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 'sqlite:///bookmarks.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.secret_key = os.getenv('APP_SECRET_KEY', 'change-this-in-production')

app.config.update(
    SESSION_TYPE='filesystem',
    PERMANENT_SESSION_LIFETIME=timedelta(days=7),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE='Lax',
    SESSION_COOKIE_SECURE=os.getenv('FLASK_ENV') == 'production'
)

Session(app)
db.init_app(app)
migrate = Migrate(app, db)

allowed_origins = os.getenv('CORS_ORIGINS', 'http://127.0.0.1:5173,http://localhost:5173').split(',')
CORS(
    app,
    supports_credentials=True,
    origins=[origin.strip() for origin in allowed_origins],
    allow_headers=['Content-Type', 'Authorization'],
    methods=['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    expose_headers=['Set-Cookie']
)


def normalize_url(url: str) -> str:
    if not url:
        return ''
    cleaned = url.strip()
    if not cleaned.startswith(('http://', 'https://')):
        cleaned = f'https://{cleaned}'
    return cleaned


def parse_tags(raw_tags):
    if raw_tags is None:
        return ''
    if isinstance(raw_tags, list):
        cleaned_tags = [tag.strip().lower() for tag in raw_tags if tag and tag.strip()]
    else:
        cleaned_tags = [tag.strip().lower() for tag in str(raw_tags).split(',') if tag.strip()]
    # de-duplicate while preserving order
    unique_tags = list(dict.fromkeys(cleaned_tags))
    return ','.join(unique_tags)


def serialize_bookmark(bookmark: Bookmark):
    return {
        'id': bookmark.id,
        'title': bookmark.title,
        'url': bookmark.url,
        'description': bookmark.description,
        'tags': bookmark.tags.split(',') if bookmark.tags else [],
        'is_favorite': bookmark.is_favorite,
        'collection_id': bookmark.collection_id,
        'collection_title': bookmark.collection.title if bookmark.collection else None,
        'created_at': bookmark.created_at,
        'updated_at': bookmark.updated_at,
    }


@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({'status': 'ok'}), 200


@app.route('/signup', methods=['POST'])
def signup():
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    password = data.get('password')
    confirmation = data.get('confirmation')

    if not email:
        return jsonify({'error': 'must provide email'}), 400
    if not password:
        return jsonify({'error': 'must provide password'}), 400
    if not confirmation:
        return jsonify({'error': 'must provide confirmation'}), 400
    if confirmation != password:
        return jsonify({'error': 'password and confirmation must match'}), 400
    if len(password) < 8:
        return jsonify({'error': 'password must be at least 8 characters'}), 400

    try:
        hashed_password = generate_password_hash(password)
        new_user = User(email=email, hash=hashed_password)
        db.session.add(new_user)
        db.session.flush()

        user_collection = Collection(title='General', user_id=new_user.id)
        db.session.add(user_collection)
        db.session.commit()

        session['user_id'] = new_user.id
        session.permanent = True
        return jsonify({'message': 'User registered successfully'}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'User already exists or an error occurred'}), 400


@app.route('/login', methods=['POST'])
def login():
    session.clear()
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    password = data.get('password')

    if not email:
        return jsonify({'error': 'must provide email'}), 400
    if not password:
        return jsonify({'error': 'must provide password'}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.hash, password):
        return jsonify({'error': 'invalid username and/or password'}), 400

    session['user_id'] = user.id
    session.permanent = True
    return jsonify({'message': 'User logged in successfully'}), 200


@app.route('/logout')
def logout():
    session.clear()
    return jsonify({'message': 'User logged out successfully'}), 200


@app.route('/check-auth', methods=['GET'])
def check_auth():
    if session.get('user_id'):
        return jsonify({'isAuthenticated': True}), 200
    return jsonify({'isAuthenticated': False}), 401


@app.route('/bookmarks', methods=['POST'])
@login_required
def create_bookmark():
    data = request.get_json() or {}
    title = (data.get('title') or '').strip()
    url = normalize_url(data.get('url'))
    description = (data.get('description') or '').strip()
    tags = parse_tags(data.get('tags'))
    collection_id = data.get('collectionId')
    is_favorite = bool(data.get('isFavorite', False))

    if not title or not url:
        return jsonify({'error': 'Title and URL are required'}), 400

    if collection_id:
        collection = Collection.query.get(collection_id)
        if not collection or collection.user_id != session['user_id']:
            return jsonify({'error': 'Invalid collection selected'}), 400

    try:
        bookmark = Bookmark(
            title=title,
            url=url,
            description=description,
            tags=tags,
            is_favorite=is_favorite,
            user_id=session['user_id'],
            collection_id=collection_id,
        )
        db.session.add(bookmark)
        db.session.commit()
        return jsonify({'message': 'Bookmark created successfully', 'bookmark': serialize_bookmark(bookmark)}), 200
    except Exception:
        db.session.rollback()
        return jsonify({'error': 'Failed to create bookmark'}), 500


@app.route('/bookmarks', methods=['GET'])
@login_required
def get_bookmarks():
    bookmarks = (
        Bookmark.query
        .filter(Bookmark.user_id == session['user_id'])
        .order_by(Bookmark.created_at.desc())
        .all()
    )
    return jsonify([serialize_bookmark(bookmark) for bookmark in bookmarks]), 200


@app.route('/bookmarks/search', methods=['GET'])
@login_required
def search_bookmarks():
    page = max(request.args.get('page', default=1, type=int), 1)
    page_size = min(max(request.args.get('page_size', default=12, type=int), 1), 100)
    query_text = (request.args.get('q', default='', type=str) or '').strip().lower()
    collection_id = request.args.get('collection_id', type=int)
    favorites_only = request.args.get('favorites_only', default='false', type=str).lower() == 'true'

    query = Bookmark.query.filter_by(user_id=session['user_id'])

    if collection_id:
        query = query.filter(Bookmark.collection_id == collection_id)

    if favorites_only:
        query = query.filter(Bookmark.is_favorite.is_(True))

    if query_text:
        like_pattern = f'%{query_text}%'
        query = query.filter(
            or_(
                Bookmark.title.ilike(like_pattern),
                Bookmark.url.ilike(like_pattern),
                Bookmark.description.ilike(like_pattern),
                Bookmark.tags.ilike(like_pattern),
            )
        )

    total_items = query.count()
    bookmarks = query.order_by(Bookmark.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()

    return jsonify({
        'items': [serialize_bookmark(bookmark) for bookmark in bookmarks],
        'pagination': {
            'page': page,
            'page_size': page_size,
            'total_items': total_items,
            'total_pages': (total_items + page_size - 1) // page_size,
        },
        'filters': {
            'q': query_text,
            'collection_id': collection_id,
            'favorites_only': favorites_only,
        },
    }), 200


@app.route('/bookmarks/<int:bookmark_id>', methods=['GET'])
@login_required
def get_bookmark(bookmark_id):
    bookmark = Bookmark.query.get_or_404(bookmark_id)
    if bookmark.user_id != session['user_id']:
        return jsonify({'error': 'Unauthorized'}), 403
    return jsonify(serialize_bookmark(bookmark)), 200


@app.route('/bookmarks/<int:bookmark_id>', methods=['PUT'])
@login_required
def update_bookmark(bookmark_id):
    data = request.get_json() or {}
    bookmark = Bookmark.query.get_or_404(bookmark_id)

    if bookmark.user_id != session['user_id']:
        return jsonify({'error': 'Unauthorized'}), 403

    if 'title' in data:
        bookmark.title = (data.get('title') or '').strip() or bookmark.title
    if 'url' in data:
        bookmark.url = normalize_url(data.get('url'))
    if 'description' in data:
        bookmark.description = (data.get('description') or '').strip()
    if 'collectionId' in data:
        collection_id = data.get('collectionId')
        if collection_id:
            collection = Collection.query.get(collection_id)
            if not collection or collection.user_id != session['user_id']:
                return jsonify({'error': 'Invalid collection selected'}), 400
        bookmark.collection_id = collection_id
    if 'tags' in data:
        bookmark.tags = parse_tags(data.get('tags'))
    if 'isFavorite' in data:
        bookmark.is_favorite = bool(data.get('isFavorite'))

    db.session.commit()
    return jsonify({'message': 'Bookmark updated successfully', 'bookmark': serialize_bookmark(bookmark)}), 200


@app.route('/bookmarks/<int:bookmark_id>', methods=['DELETE'])
@login_required
def delete_bookmark(bookmark_id):
    bookmark = Bookmark.query.get_or_404(bookmark_id)
    if bookmark.user_id != session['user_id']:
        return jsonify({'error': 'Unauthorized'}), 403

    db.session.delete(bookmark)
    db.session.commit()
    return jsonify({'message': 'Bookmark deleted successfully'}), 200


@app.route('/collections', methods=['POST'])
@login_required
def create_collection():
    data = request.get_json() or {}
    title = (data.get('title') or '').strip()
    description = (data.get('description') or '').strip()
    if not title:
        return jsonify({'error': 'Collection name is required'}), 400

    existing_collection = Collection.query.filter_by(title=title, user_id=session['user_id']).first()
    if existing_collection:
        return jsonify({'error': 'Collection with this name already exists'}), 400

    collection = Collection(title=title, description=description, user_id=session['user_id'])
    db.session.add(collection)
    db.session.commit()

    return jsonify({'message': 'Collection created successfully', 'collection': {
        'id': collection.id,
        'title': collection.title,
        'description': collection.description,
        'created_at': collection.created_at,
    }}), 200


@app.route('/collections', methods=['GET'])
@login_required
def get_collections():
    collections = Collection.query.order_by(Collection.created_at.desc()).filter_by(user_id=session['user_id']).all()
    return jsonify([
        {
            'id': collection.id,
            'title': collection.title,
            'description': collection.description,
            'created_at': collection.created_at,
        }
        for collection in collections
    ]), 200


@app.route('/collections/<int:collection_id>', methods=['GET'])
@login_required
def get_collection_title(collection_id):
    collection = Collection.query.get_or_404(collection_id)
    if collection.user_id != session['user_id']:
        return jsonify({'error': 'Unauthorized'}), 403
    return jsonify({'title': collection.title}), 200


@app.route('/collection_bookmarks/<int:collection_id>', methods=['GET'])
@login_required
def get_collection_bookmarks(collection_id):
    collection = Collection.query.get_or_404(collection_id)
    if collection.user_id != session['user_id']:
        return jsonify({'error': 'Unauthorized'}), 403

    bookmarks = Bookmark.query.filter_by(collection_id=collection_id, user_id=session['user_id']).all()
    return jsonify([serialize_bookmark(bookmark) for bookmark in bookmarks]), 200


@app.route('/preview', methods=['GET'])
@login_required
def get_preview():
    url = request.args.get('url')
    if not url:
        return jsonify({'error': 'URL is required'}), 400

    try:
        normalized_url = normalize_url(url)
        response = requests.get(normalized_url, timeout=5)
        soup = BeautifulSoup(response.text, 'html.parser')

        meta_tags = soup.find_all('meta')
        preview_data = {'title': None, 'description': None, 'image': None}

        for tag in meta_tags:
            if 'property' in tag.attrs:
                if tag.attrs['property'] == 'og:title':
                    preview_data['title'] = tag.attrs.get('content')
                elif tag.attrs['property'] == 'og:description':
                    preview_data['description'] = tag.attrs.get('content')
                elif tag.attrs['property'] == 'og:image':
                    image_url = tag.attrs.get('content')
                    if image_url:
                        preview_data['image'] = urljoin(normalized_url, image_url)

        if not preview_data['title']:
            title_tag = soup.find('title')
            if title_tag:
                preview_data['title'] = title_tag.string

        if not preview_data['description']:
            desc_tag = soup.find('meta', attrs={'name': 'description'})
            if desc_tag:
                preview_data['description'] = desc_tag.get('content')

        if not preview_data['image']:
            first_img = soup.find('img')
            if first_img and 'src' in first_img.attrs:
                preview_data['image'] = urljoin(normalized_url, first_img['src'])

        return jsonify(preview_data)

    except Exception:
        return jsonify({'error': 'Failed to fetch preview'}), 500


if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    app.run(debug=True)
