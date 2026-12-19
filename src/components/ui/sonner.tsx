import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = (props: ToasterProps) => (
  <Sonner theme="system" position="bottom-center" richColors closeButton className="toaster group" {...props} />
)

export { Toaster }
