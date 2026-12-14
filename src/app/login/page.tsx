import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="card">
        <h1 className="text-xl font-bold">Sign in or create an account</h1>
        <p className="mt-1 text-sm text-slate-600">New accounts get 2 free checks.</p>
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">Sign-in failed. Please try again.</p>}
        <LoginForm next={typeof next === "string" ? next : "/dashboard"} />
      </div>
    </div>
  );
}
