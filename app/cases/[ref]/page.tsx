import { CaseDetail } from "@/components/CaseDetail";

export default async function Page(props: PageProps<"/cases/[ref]">) {
  const { ref } = await props.params;
  return <CaseDetail caseRef={decodeURIComponent(ref)} />;
}
