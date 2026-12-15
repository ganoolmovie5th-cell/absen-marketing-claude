import App from "@/components/App";

// The root layout template does not apply to the page in the same segment, so spell the title out.
export const metadata = { title: { absolute: "Tugas | Absen Marketing Toyo" } };

export default function Home() {
  return <App />;
}
