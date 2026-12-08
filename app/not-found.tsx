import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">找不到這一頁</h1>
      <p className="leading-7 text-muted-foreground">這一頁不在練習裡。請回到開始。</p>
      <Link href="/" className="font-medium text-primary underline-offset-4 hover:underline">
        返回開始
      </Link>
    </div>
  );
}
