import { TextLink } from "@/components/link";
import { WaitNotice } from "@/components/notice";

export function RentOnlyNotice({
  title,
  detail,
  link,
}: {
  title: string;
  detail: string;
  link?: { href: string; label: string };
}) {
  return (
    <div className="space-y-2.5">
      <WaitNotice role="status">
        <p>{title}</p>
        <p>{detail}</p>
      </WaitNotice>
      {link && (
        <TextLink href={link.href} layout="standalone">
          {link.label}
        </TextLink>
      )}
    </div>
  );
}
