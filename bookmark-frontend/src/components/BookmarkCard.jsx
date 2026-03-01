import React, { useState, useCallback, memo } from "react";
import { FaPen, FaTrash, FaStar } from "react-icons/fa";
import { useInView } from 'react-intersection-observer';
import EditBookmarkModal from "./EditBookmarkModal";
import { bookmarksAPI } from "../services/api";

const BookmarkCard = memo(({ bookmark, onDelete }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  
  // Set up intersection observer
  const { ref, inView } = useInView({
    triggerOnce: true, // Only trigger once
    threshold: 0.1 // Trigger when 10% of the card is visible
  });

  // Fetch preview when card comes into view
  const fetchPreview = useCallback(async () => {
    if (!inView) return; // Don't fetch if not in view

    // Check cache first
    const cachedPreview = localStorage.getItem(`preview-${bookmark.url}`);
    if (cachedPreview) {
      setPreview(JSON.parse(cachedPreview));
      setLoading(false);
      return;
    }

    try {
      const data = await bookmarksAPI.getPreview(bookmark.url);
      setPreview(data);
      localStorage.setItem(`preview-${bookmark.url}`, JSON.stringify(data));
    } catch (error) {
      console.error('Error fetching preview:', error);
    } finally {
      setLoading(false);
    }
  }, [inView, bookmark.url]);

  // Only fetch when card comes into view
  React.useEffect(() => {
    if (inView) {
      fetchPreview();
    }
  }, [inView, fetchPreview]);

  const handleEditClick = useCallback((e) => {
    e.stopPropagation();
    setIsEditing(true);
  }, []);

  const handleCloseEditModal = useCallback(() => {
    setIsEditing(false);
  }, []);

  const handleImageError = useCallback((e) => {
    setImageError(true);
    e.target.src = '/placeholder-image.png';
  }, []);

  const handleCardClick = useCallback(() => {
    window.open(
      bookmark.url.startsWith('http') ? bookmark.url : `https://${bookmark.url}`,
      "_blank"
    );
  }, [bookmark.url]);

  const handleDelete = useCallback(async (e) => {
    e.stopPropagation();
    try {
      await bookmarksAPI.delete(bookmark.id);
      onDelete(bookmark.id);
    } catch (error) {
      console.error('Error deleting bookmark:', error);
    }
  }, [bookmark.id, onDelete]);

  return (
    <div
      ref={ref} // Add intersection observer ref
      className="bg-white p-4 rounded shadow cursor-pointer hover:shadow-lg relative flex flex-col h-full"
      onClick={handleCardClick}
    >
      {/* Preview Image with help & guidancefrom Claude AI */}
      <div className="mb-2 relative aspect-video bg-gray-100 rounded overflow-hidden">
        {!inView || loading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="animate-pulse bg-gray-200 w-full h-full"></div>
          </div>
        ) : preview?.image && !imageError ? (
          <img
            loading="lazy"
            src={preview.image}
            alt={preview.title || bookmark.title}
            className="w-full h-full object-cover"
            onError={handleImageError}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-200">
            <span className="text-gray-400">No preview available</span>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-grow">
        <h3 className="text-sm font-semibold mb-1 line-clamp-1">
          {bookmark.title}
          {bookmark.is_favorite && <FaStar className="text-yellow-500 inline ml-1" size={12} />}
        </h3>
        <p className="text-sm text-gray-600 line-clamp-2">
          {preview?.description || bookmark.description}
        </p>
        {bookmark.tags?.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {bookmark.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex justify-end mt-2 space-x-1">
        <button
          onClick={handleEditClick}
          className="text-gray-400 hover:text-gray-600"
          title="Edit Bookmark"
        >
          <FaPen size={12} />
        </button>
        <button
          onClick={handleDelete}
          className="text-gray-400 hover:text-red-600"
          title="Delete Bookmark"
        >
          <FaTrash size={12} />
        </button>
      </div>

      {/* Edit Modal */}
      {isEditing && (
        <div onClick={(e) => e.stopPropagation()}>
          <EditBookmarkModal
            bookmark={bookmark}
            onClose={handleCloseEditModal}
            onSave={() => setIsEditing(false)}
          />
        </div>
      )}
    </div>
  );
});

BookmarkCard.displayName = 'BookmarkCard';

export default BookmarkCard;
