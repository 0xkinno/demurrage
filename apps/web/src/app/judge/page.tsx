import { getSnap } from "@/lib/snap";
import JudgeClient from "./JudgeClient";
export const revalidate = 60;
export const metadata = { title: "For judges" };
export default async function Page() { return <JudgeClient initialSnap={await getSnap()} />; }
