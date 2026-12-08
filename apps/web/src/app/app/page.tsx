import { computeBill } from "@/lib/billServer";
import BillClient from "./BillClient";
export const revalidate = 60;
export const metadata = { title: "Your bill" };
/** A public Jupiter position with a large size, shown until the visitor pastes their own address. */
const EXAMPLE_OWNER = "dknrba3fnkjRPGYAVe7HgjKSmn5rhbNMQjMu2dNp8Gb";
export default async function Page() {
  let example = null;
  try { example = JSON.parse(JSON.stringify(await computeBill(EXAMPLE_OWNER))); if (!example.count) example = null; } catch { example = null; }
  return <BillClient example={example} />;
}
