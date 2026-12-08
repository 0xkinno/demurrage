import facts from "../../../public/data/facts.json";
import { getSnap } from "@/lib/snap";
import ReceiptsClient, { type Facts } from "./ReceiptsClient";
export const revalidate = 60;
export const metadata = { title: "Receipts" };
export default async function Page() { return <ReceiptsClient initialSnap={await getSnap()} initialFacts={facts as unknown as Facts} />; }
