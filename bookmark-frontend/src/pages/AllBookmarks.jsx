import React, { useState, useEffect } from "react";
import BookmarkCard from "../components/BookmarkCard";
import AddBookmarkModal from "../components/AddBookmarkModal";
import { bookmarksAPI, collectionsAPI } from "../services/api";

const PAGE_SIZE = 12;

export default function AllBookmarks() {
  const [bookmarks, setBookmarks] = useState([]);
  const [collections, setCollections] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [activeCollection, setActiveCollection] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchCollections = async () => {
    try {
      const data = await collectionsAPI.getAll();
      setCollections(data);
    } catch (error) {
      console.error("Error fetching collections:", error);
    }
  };

  const fetchBookmarks = async () => {
    try {
      const params = {
        page,
        page_size: PAGE_SIZE,
        q: searchText,
      };

      if (activeCollection) {
        params.collection_id = activeCollection;
      }

      if (favoritesOnly) {
        params.favorites_only = true;
      }

      const data = await bookmarksAPI.search(params);
      setBookmarks(data.items || []);
      setTotalPages(data.pagination?.total_pages || 1);
    } catch (error) {
      console.error("Error fetching bookmarks:", error);
    }
  };

  useEffect(() => {
    fetchCollections();
  }, []);

  useEffect(() => {
    fetchBookmarks();
  }, [page, searchText, activeCollection, favoritesOnly]);

  const handleDeleteBookmark = async (bookmarkId) => {
    setBookmarks((prev) => prev.filter((bookmark) => bookmark.id !== bookmarkId));
  };

  const goToPage = (nextPage) => {
    if (nextPage < 1 || nextPage > totalPages) {
      return;
    }
    setPage(nextPage);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Enterprise Bookmarks</h1>
        <button
          onClick={() => setShowAddModal(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        >
          + Add Bookmark
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-4 bg-white p-4 rounded border border-gray-200">
        <input
          type="text"
          value={searchText}
          onChange={(e) => {
            setPage(1);
            setSearchText(e.target.value);
          }}
          placeholder="Search title, URL, description, or tags"
          className="border rounded px-3 py-2 md:col-span-2"
        />
        <select
          value={activeCollection}
          onChange={(e) => {
            setPage(1);
            setActiveCollection(e.target.value);
          }}
          className="border rounded px-3 py-2"
        >
          <option value="">All collections</option>
          {collections.map((collection) => (
            <option key={collection.id} value={collection.id}>
              {collection.title}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={favoritesOnly}
            onChange={(e) => {
              setPage(1);
              setFavoritesOnly(e.target.checked);
            }}
          />
          Favorites only
        </label>
      </div>

      <div>
        {bookmarks.length === 0 ? (
          <div className="text-sm text-gray-500 bg-white p-6 rounded border border-dashed">
            No bookmarks match your filters.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 py-2">
            {bookmarks.map((bookmark) => (
              <BookmarkCard key={bookmark.id} bookmark={bookmark} onDelete={handleDeleteBookmark} />
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <button
          onClick={() => goToPage(page - 1)}
          disabled={page <= 1}
          className="px-3 py-2 rounded border disabled:opacity-50"
        >
          Previous
        </button>
        <span className="text-sm text-gray-600">Page {page} of {Math.max(totalPages, 1)}</span>
        <button
          onClick={() => goToPage(page + 1)}
          disabled={page >= totalPages}
          className="px-3 py-2 rounded border disabled:opacity-50"
        >
          Next
        </button>
      </div>

      {showAddModal && (
        <AddBookmarkModal
          onClose={() => setShowAddModal(false)}
          onSave={() => {
            setShowAddModal(false);
            fetchBookmarks();
          }}
        />
      )}
    </div>
  );
}
