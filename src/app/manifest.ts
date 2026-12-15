import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pengadaan Kantor Digital",
    short_name: "Pengadaan",
    description: "Sistem pengajuan dan pengadaan kantor berbasis digital",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/images/amanda-logo.png",
        sizes: "any",
        type: "image/png",
      },
    ],
  };
}
