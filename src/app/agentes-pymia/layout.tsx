import { AgentDataProvider } from "./AgentDataContext";

export default function AgentesPymiaLayout({ children }: { children: React.ReactNode }) {
  return <AgentDataProvider>{children}</AgentDataProvider>;
}
