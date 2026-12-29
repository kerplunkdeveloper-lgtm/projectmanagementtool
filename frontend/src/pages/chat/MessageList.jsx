import { memo } from "react";
import MessageItem from "./MessageItem";
import { isDifferentDay } from "./chatHelpers";

/**
 * Memoized message list. The parent re-renders on every keystroke (input state lives there);
 * with stable props this component, and the per-message mapping, is skipped entirely.
 * Returns a fragment so the parent's `space-y-*` still applies to each row.
 */
const MessageList = memo(
  ({
    messages,
    currentUserId,
    isAdmin,
    isGroupType,
    reactionPickerMessage,
    activeOptionsDropdown,
    isMemberOnline,
    ...handlers
  }) => (
    <>
      {messages.map((m, index) => {
        const prevMsg = index > 0 ? messages[index - 1] : null;
        const showDateSeparator = !prevMsg || isDifferentDay(m?.createdAt, prevMsg?.createdAt);
        const isFirstInGroup =
          !prevMsg ||
          showDateSeparator ||
          prevMsg.messageType === "call" ||
          (prevMsg.sender?._id || prevMsg.sender) !== (m.sender?._id || m.sender);
        return (
          <MessageItem
            key={m._id || index}
            m={m}
            showDateSeparator={showDateSeparator}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            isGroupType={isGroupType}
            isFirstInGroup={isFirstInGroup}
            isSenderOnline={isMemberOnline(m.sender?._id || m.sender)}
            isReactionPickerOpen={reactionPickerMessage === m._id}
            isOptionsOpen={activeOptionsDropdown === m._id}
            {...handlers}
          />
        );
      })}
    </>
  )
);

MessageList.displayName = "MessageList";
export default MessageList;
