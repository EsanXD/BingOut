/**
 * Compresses an uploaded or clipboard-pasted screenshot into a lightweight WebP
 * Blob (<= 1280px wide) directly in the browser before uploading to storage.
 */
export async function compressImageToWebp(file: File | Blob): Promise<File> {
  if (typeof window === "undefined") {
    return file instanceof File
      ? file
      : new File([file], "proof.png", { type: file.type || "image/png" });
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        const maxWidth = 1280;
        let width = img.naturalWidth || 1280;
        let height = img.naturalHeight || 720;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(
            file instanceof File
              ? file
              : new File([file], "proof.png", { type: file.type || "image/png" })
          );
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob) {
              resolve(new File([blob], "proof.webp", { type: "image/webp" }));
            } else {
              resolve(
                file instanceof File
                  ? file
                  : new File([file], "proof.png", {
                      type: file.type || "image/png",
                    })
              );
            }
          },
          "image/webp",
          0.78
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(
          file instanceof File
            ? file
            : new File([file], "proof.png", { type: file.type || "image/png" })
        );
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(
        file instanceof File
          ? file
          : new File([file], "proof.png", { type: file.type || "image/png" })
      );
    };

    img.src = objectUrl;
  });
}
