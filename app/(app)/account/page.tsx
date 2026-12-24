import type { Metadata } from "next";
import { AccountForms } from "@/components/AccountForms";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tài khoản",
};

export default async function AccountPage() {
  const user = await requireUser();

  return (
    <div className="screen is-active">
      <header className="page-head">
        <div>
          <h1>Tài khoản</h1>
          <p className="sub">Thông tin cá nhân và mật khẩu đăng nhập của bạn</p>
        </div>
      </header>
      <AccountForms user={{ name: user.name, email: user.email, jobTitle: user.jobTitle }} />
    </div>
  );
}
