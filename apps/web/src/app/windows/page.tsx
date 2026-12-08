import { getSnap } from "@/lib/snap";
import WindowsClient from "./WindowsClient";
export const revalidate = 60;
export const metadata = { title: "Windows" };
export default async function Page() { return <WindowsClient initialSnap={await getSnap()} />; }
