"""add bookmark metadata fields

Revision ID: 7c3f9b2a9f1c
Revises: 2eab2614c84b
Create Date: 2026-03-01 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '7c3f9b2a9f1c'
down_revision = '2eab2614c84b'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('bookmark', sa.Column('tags', sa.String(length=300), nullable=True))
    op.add_column('bookmark', sa.Column('is_favorite', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('bookmark', sa.Column('updated_at', sa.DateTime(), nullable=True))


def downgrade():
    op.drop_column('bookmark', 'updated_at')
    op.drop_column('bookmark', 'is_favorite')
    op.drop_column('bookmark', 'tags')
