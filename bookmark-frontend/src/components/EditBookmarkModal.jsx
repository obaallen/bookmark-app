import React, { useState, useEffect } from "react";
import { bookmarksAPI, collectionsAPI } from "../services/api";

export default function EditBookmarkModal({ onClose, onSave, bookmark }) {
  const [collections, setCollections] = useState([]);
  const [url, setUrl] = useState(bookmark.url);
  const [title, setTitle] = useState(bookmark.title);
  const [description, setDescription] = useState(bookmark.description || "");
  const [collectionId, setCollectionId] = useState(bookmark.collection_id || "");
  const [creatingNewCollection, setCreatingNewCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [tags, setTags] = useState((bookmark.tags || []).join(", "));
  const [isFavorite, setIsFavorite] = useState(Boolean(bookmark.is_favorite));
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchCollections = async () => {
      try {
        const response = await collectionsAPI.getAll();
        setCollections(response);
      } catch (fetchError) {
        console.error("Error fetching collections:", fetchError);
        setError("Failed to load collections");
      }
    };
    fetchCollections();
  }, []);

  const handleCollectionChange = (e) => {
    const value = e.target.value;
    if (value === "new") {
      setCreatingNewCollection(true);
      setCollectionId("");
    } else {
      setCreatingNewCollection(false);
      setCollectionId(value);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      let finalCollectionId = collectionId;

      if (creatingNewCollection && newCollectionName.trim()) {
        const response = await collectionsAPI.create({
          title: newCollectionName.trim(),
        });
        finalCollectionId = response.collection.id;
      }

      const updatedBookmark = await bookmarksAPI.update(bookmark.id, {
        url,
        title,
        description,
        tags,
        isFavorite,
        collectionId: finalCollectionId ? Number(finalCollectionId) : null,
      });

      onSave(updatedBookmark);
      onClose();
      window.location.reload();
    } catch (submitError) {
      setError(submitError.message || "Failed to update bookmark");
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="bg-white rounded shadow p-6 w-full max-w-md relative">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="absolute top-2 right-2 text-gray-500 hover:text-gray-800"
        >
          ✕
        </button>
        <h2 className="text-xl font-bold mb-4">Edit Bookmark</h2>

        {error && <p className="text-red-500 text-sm mb-2">{error}</p>}

        <form onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()} className="space-y-4">
          <div>
            <label className="block mb-1 font-medium" htmlFor="title">
              Title
            </label>
            <input
              id="title"
              type="text"
              className="border rounded w-full px-3 py-2"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <label className="block mb-1 font-medium" htmlFor="url">
              URL
            </label>
            <input
              id="url"
              type="text"
              className="border rounded w-full px-3 py-2"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="collection" className="block mb-1 font-medium">
              Collection
            </label>
            {!creatingNewCollection && (
              <select
                id="collection"
                className="border rounded w-full px-3 py-2"
                value={collectionId}
                onChange={handleCollectionChange}
              >
                <option value="">Select a collection</option>
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.id}>
                    {collection.title}
                  </option>
                ))}
                <option value="new">+ New Collection</option>
              </select>
            )}

            {creatingNewCollection && (
              <div className="mt-2">
                <input
                  type="text"
                  className="border rounded w-full px-3 py-2"
                  placeholder="New collection name"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNewCollection(false);
                    setNewCollectionName("");
                  }}
                  className="text-sm text-gray-500 mt-1 hover:text-gray-700"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block mb-1 font-medium" htmlFor="description">
              Description
            </label>
            <textarea
              id="description"
              className="border rounded w-full px-3 py-2"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div>
            <label className="block mb-1 font-medium" htmlFor="tags">
              Tags
            </label>
            <input
              id="tags"
              type="text"
              className="border rounded w-full px-3 py-2"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Comma-separated tags"
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
            />
            Mark as favorite
          </label>

          <div className="flex justify-end">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              type="button"
              className="text-gray-700 bg-gray-200 px-4 py-2 rounded mr-2 hover:bg-gray-300"
            >
              Cancel
            </button>
            <button type="submit" className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
