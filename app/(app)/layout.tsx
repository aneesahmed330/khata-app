import { BottomNav, Sidebar } from "@/components/BottomNav";
import { CommandPalette } from "@/components/CommandPalette";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { UserDoc } from "@/lib/types";
import { ObjectId } from "mongodb";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  const user =
    session && ObjectId.isValid(session.userId)
      ? await (
          await getDb()
        )
          .collection<UserDoc>("users")
          .findOne(
            { _id: new ObjectId(session.userId) },
            { projection: { name: 1, avatar: 1 } },
          )
      : null;
  const name = user?.name || session?.email.split("@")[0] || "Khata";

  return (
    <div className="min-h-screen">
      <Sidebar name={name} avatar={user?.avatar} />
      {/* pb clears the phone tab bar + safe area; the sidebar takes over from md up */}
      <div className="pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-10 md:pl-[240px]">
        <div className="w-full max-w-[1600px] px-4 md:px-8">
          {children}
        </div>
      </div>
      <BottomNav />
      <CommandPalette />
    </div>
  );
}
