import type { Metadata } from "next";
import { RomiApp } from "./RomiApp";

export const metadata: Metadata = {
  title: "ROMI — Your Khmer name, in Latin",
  description: "A fast, private workspace for romanizing Cambodian Khmer names.",
};

export default function Home() {
  return <RomiApp />;
}
