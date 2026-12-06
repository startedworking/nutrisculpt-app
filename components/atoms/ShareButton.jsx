"use client";

import React, { useState } from "react";

/**
 * ShareButton - Reusable component for sharing calculator results
 *
 * @param {Function} onGenerateImage - Function to generate image blob
 * @param {Object} shareData - Share data containing title, text, and url
 * @param {string} className - Additional CSS classes
 * @param {string} variant - Button style variant ('primary' or 'secondary')
 */
const ShareButton = ({ onGenerateImage, shareData, className = "", variant = "primary" }) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [error, setError] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);

  const hasNativeShare = typeof navigator !== 'undefined' && !!navigator.share;

  const shareOptions = [
    { id: 'copy', name: 'Copy Link', icon: '🔗' },
    { id: 'pinterest', name: 'Pinterest', icon: '📌' },
    { id: 'facebook', name: 'Facebook', icon: '📘' },
    { id: 'whatsapp', name: 'WhatsApp', icon: '💬' },
    ...(hasNativeShare ? [{ id: 'native', name: 'More apps', icon: '📱' }] : []),
    { id: 'instagram', name: 'Instagram', icon: '📸' },
    { id: 'snapchat', name: 'Snapchat', icon: '👻' },
    { id: 'download', name: 'Download Image', icon: '⬇️' },
  ];

  const openShareMenu = () => {
    setError(null);
    setStatusMessage(null);
    setShowShareMenu(!showShareMenu);
  };

  // Save an actual PNG file via a temporary anchor. Throws when no blob is
  // available so callers can surface an understandable error.
  const downloadImage = (blob, message = null) => {
    if (!blob) {
      throw new Error('The image could not be generated. Please try again.');
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${shareData.title.replace(/\s+/g, '_').toLowerCase()}_result.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (message) setStatusMessage(message);
  };

  const copyToClipboard = async () => {
    const text = `${shareData.text} ${shareData.url}`;
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for browsers/contexts without clipboard permission.
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (!copied) {
        throw new Error('Copy failed. Please copy the link manually.');
      }
    }
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  // URL-only social destinations. These never claim an image was shared.
  const openSocialDestination = (platform) => {
    const encodedText = encodeURIComponent(shareData.text);
    const encodedUrl = encodeURIComponent(shareData.url);
    switch (platform) {
      case 'pinterest':
        window.open(
          `https://pinterest.com/pin/create/button/?url=${encodedUrl}&description=${encodedText}`,
          '_blank',
          'width=750,height=750'
        );
        break;
      case 'facebook':
        window.open(
          `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
          '_blank',
          'width=600,height=400'
        );
        break;
      case 'whatsapp':
        window.open(`https://wa.me/?text=${encodedText}%20${encodedUrl}`, '_blank');
        break;
      default:
        break;
    }
  };

  const shareNatively = async () => {
    if (!navigator.share) {
      // Unsupported: fall back to downloading the image instead of failing.
      const blob = await onGenerateImage();
      downloadImage(
        blob,
        'Native sharing is not supported in this browser. The result image was downloaded instead.'
      );
      return;
    }
    const payload = {
      title: shareData.title,
      text: shareData.text,
      url: shareData.url,
    };
    // Attach the PNG only when this browser can share files; image generation
    // is optional for native sharing, so failures fall back to URL-only.
    try {
      const blob = await onGenerateImage();
      if (blob && navigator.canShare) {
        const file = new File([blob], 'result.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          payload.files = [file];
        }
      }
    } catch {
      // Share the link without the image.
    }
    await navigator.share(payload);
  };

  const handleShare = async (platform) => {
    setIsGenerating(true);
    setError(null);
    setStatusMessage(null);
    try {
      switch (platform) {
        case 'copy':
          await copyToClipboard();
          setShowShareMenu(false);
          break;
        case 'pinterest':
        case 'facebook':
        case 'whatsapp':
          openSocialDestination(platform);
          setShowShareMenu(false);
          break;
        case 'instagram':
        case 'snapchat': {
          // These platforms do not accept direct image sharing; download the
          // PNG and explain how to attach it. Keep the menu open so the
          // instruction stays visible.
          const blob = await onGenerateImage();
          downloadImage(
            blob,
            platform === 'instagram'
              ? 'Image saved. Open Instagram, create a new post or story, and select the image from your photos.'
              : 'Image saved. Open Snapchat, go to Camera, and upload the image from your gallery.'
          );
          break;
        }
        case 'native':
          await shareNatively();
          setShowShareMenu(false);
          break;
        case 'download':
        default: {
          const blob = await onGenerateImage();
          downloadImage(blob);
          setShowShareMenu(false);
          break;
        }
      }
    } catch (err) {
      console.error('Error sharing:', err);
      if (err && err.name === 'AbortError') {
        // The user dismissed the native share sheet; not an error.
        setShowShareMenu(false);
      } else {
        // Keep the menu open with an understandable message so the user can
        // retry or choose a different action.
        setError(
          err && err.message
            ? err.message
            : 'Something went wrong while sharing. Please try again.'
        );
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const baseClasses = "inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed";

  const variantClasses = {
    primary: "bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500 shadow-lg hover:shadow-xl",
    secondary: "bg-gray-200 text-gray-800 hover:bg-gray-300 focus:ring-gray-500 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600",
  };

  return (
    <div className={`${className}`}>
      <button
        onClick={openShareMenu}
        disabled={isGenerating}
        className={`${baseClasses} ${variantClasses[variant]}`}
      >
        {isGenerating ? (
          <>
            <span className="animate-spin">⏳</span>
            <span>Generating...</span>
          </>
        ) : (
          <>
            <span>📤</span>
            <span>{copySuccess ? 'Copied!' : 'Share Result'}</span>
          </>
        )}
      </button>

      {showShareMenu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black bg-opacity-50"
            onClick={() => setShowShareMenu(false)}
          />
          <div className="relative bg-white dark:bg-gray-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                Share Your Result
              </h3>
              <button
                onClick={() => setShowShareMenu(false)}
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {shareOptions.map((option) => (
                <button
                  key={option.id}
                  onClick={() => handleShare(option.id)}
                  disabled={isGenerating}
                  className="flex flex-col items-center p-4 rounded-xl hover:bg-gray-50 transition-colors duration-150 border border-gray-200 disabled:opacity-50"
                >
                  <span className="text-2xl mb-2">{option.icon}</span>
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    {option.name}
                  </span>
                </button>
              ))}
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-inset ring-red-200 dark:bg-red-950/40 dark:text-red-300 dark:ring-red-900/40"
              >
                {error}
              </p>
            )}
            {statusMessage && (
              <p
                role="status"
                className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 ring-1 ring-inset ring-green-200 dark:bg-green-950/40 dark:text-green-300 dark:ring-green-900/40"
              >
                {statusMessage}
              </p>
            )}

            {isGenerating && (
              <p className="mt-4 text-center text-sm text-gray-500 dark:text-gray-400">
                Preparing your image, this may take a moment...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ShareButton;