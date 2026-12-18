import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: " Sistem Informasi Pengajuan dan Realisasi Marketing",
    short_name: "A6 SIPRIMA",
    description: "Sistem Informasi Pengajuan dan Realisasi Marketing",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#7c5843",
    icons: [
      {
        src: "/images/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/images/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/images/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/images/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
