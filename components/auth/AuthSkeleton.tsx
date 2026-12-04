import { SkeletonShape } from "@/components/shared/Workspace";

export function AuthSkeleton() {
  return <main className="auth-shell auth-page min-h-svh" data-page-skeleton>
    <p className="sr-only" role="status">Loading account form…</p>
    <div aria-hidden="true" className="auth-panel space-y-5">
      <div className="workspace-hero auth-heading space-y-3">
        <SkeletonShape className="h-6 w-2/5" />
        <SkeletonShape className="h-4 w-4/5" />
      </div>
      {[1, 2].map((field) => <div className="space-y-2" key={field}>
        <SkeletonShape className="h-4 w-1/3" />
        <SkeletonShape className="h-11 w-full" />
      </div>)}
      <SkeletonShape className="h-11 w-full" />
    </div>
  </main>;
}
