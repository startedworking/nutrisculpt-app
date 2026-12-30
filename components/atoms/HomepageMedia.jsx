import Image from "next/image";

// The parent provides the reserved layout. A photo needs an approved local path
// and meaningful alternative text. The fallback is finished homepage content.
export default function HomepageMedia({ photo, sizes, className, priority = false, unoptimized = false, children }) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      {photo ? (
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes={sizes}
          priority={priority}
          unoptimized={unoptimized}
          className="object-cover"
        />
      ) : children}
    </div>
  );
}
