/** Announced when it appears. For the problem of one field, use `TextField`'s `error`. */
export function ErrorText({ children }: { readonly children?: string }) {
  if (children === undefined) return null;
  return (
    <p role="alert" className="text-sm text-pretty text-danger">
      {children}
    </p>
  );
}
