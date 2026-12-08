import facts from "../../../public/data/facts.json";
import ProofClient, { type Facts } from "./ProofClient";
export const metadata = { title: "Proof" };
export default function Page() { return <ProofClient initial={facts as unknown as Facts} />; }
