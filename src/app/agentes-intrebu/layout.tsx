import { AgentDataProvider } from "./AgentDataContext";

export default function AgentesIntrebuLayout({ children }: { children: React.ReactNode }) {
  return <AgentDataProvider>{children}</AgentDataProvider>;
}
