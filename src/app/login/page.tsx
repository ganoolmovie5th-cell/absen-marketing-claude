import LoginForm from "@/components/LoginForm";

// Satu-satunya halaman yang boleh diindeks. Halaman lain tetap noindex dari root layout.
export const metadata = {
  title: "Login",
  robots: { index: true, follow: false },
  alternates: { canonical: "/login" },
};

export default function LoginPage() {
  return <LoginForm />;
}
