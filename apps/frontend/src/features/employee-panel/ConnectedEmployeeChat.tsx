import { useMemo, useState } from "react";
import type {
  ChatMessage,
  EmployeeRecord,
  EmployeeSession,
} from "../../mocks/employeePanel";
import { useBackendChat } from "../BackendChat";
import { ChatManagement } from "./ChatManagement";
import { useIntegrationCopy } from "../../integrationCopy";
import { Button } from "../../components/ui/controls";
import { useEmployeeSocialCopy } from "./employeeSocialCopy";

export function ConnectedEmployeeChat({
  employees,
  session,
  initialUserId,
  onViewProfile,
}: {
  employees: EmployeeRecord[];
  session: EmployeeSession;
  initialUserId?: number;
  onViewProfile?: (userId: number) => void;
}) {
  const labels = useIntegrationCopy();
  const socialCopy = useEmployeeSocialCopy();
  const senderId = session.userId ?? 0;
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    () =>
      employees.find((employee) => employee.userId === initialUserId)?.id ?? 0,
  );
  const directory = employees.filter(
    (employee) => employee.active && employee.userId,
  );
  const recipient =
    directory.find(
      (employee) =>
        employee.id === selectedEmployeeId && employee.userId !== senderId,
    ) ?? directory.find((employee) => employee.userId !== senderId);
  const identity = useMemo(
    () =>
      senderId &&
      directory.some((employee) => employee.userId === senderId) &&
      recipient?.userId
        ? { senderId, receiverId: recipient.userId }
        : null,
    [
      senderId,
      recipient?.userId,
      directory.some((employee) => employee.userId === senderId),
    ],
  );
  const chat = useBackendChat(identity);
  const messages: ChatMessage[] = chat.messages.map((message) => ({
    id: message.id,
    senderId: message.senderId,
    receiverId: message.receiverId,
    author:
      employees.find((employee) => employee.userId === message.senderId)
        ?.name ?? String(message.senderId),
    recipient: recipient?.name,
    role: "empleado",
    roleName:
      employees.find((employee) => employee.userId === message.senderId)
        ?.roleName ?? "",
    text: message.message,
    time: new Date(message.sentAt).toLocaleString(),
  }));
  return (
    <ChatManagement
      employees={directory}
      session={session}
      messages={messages}
      selectedEmployeeId={recipient?.id ?? 0}
      onSelectEmployee={setSelectedEmployeeId}
      onSend={(event) => {
        event.preventDefault();
        chat.send();
      }}
      connection={{
        senderId,
        connected: chat.connected,
        loading: chat.loading,
        sending: chat.sending,
        error: chat.error,
        text: chat.text,
        setText: chat.setText,
        header: (
          <div className="mt-5 grid gap-4">
            <div className="flex items-center gap-4">
              <p role="status">
                {chat.loading
                  ? labels.load
                  : chat.connected
                    ? labels.connected
                    : labels.disconnected}
              </p>
              <Button
                variant="secondary"
                disabled={!identity || chat.sending}
                onClick={chat.retry}
              >
                {labels.retry}
              </Button>
            </div>
            {!recipient && <p>{labels.empty}</p>}
            {recipient?.userId && onViewProfile && (
              <Button
                variant="secondary"
                onClick={() => onViewProfile(recipient.userId!)}
              >
                {socialCopy.view}: {recipient.name}
              </Button>
            )}
          </div>
        ),
      }}
    />
  );
}
