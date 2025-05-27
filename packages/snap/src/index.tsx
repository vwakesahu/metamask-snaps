import type { OnHomePageHandler, OnUserInputHandler } from "@metamask/snaps-sdk";
import { UserInputEventType } from "@metamask/snaps-sdk";
import { Box, Heading, Text, Form, Input, Button } from "@metamask/snaps-sdk/jsx";

// Simple state to store messages
let messages: string[] = [];

// Helper function to render messages without using .map()
const renderMessages = () => {
  if (messages.length === 0) return null;

  const messageElements = [];
  for (let i = 0; i < messages.length; i++) {
    messageElements.push(
      <Text key={`msg-${i}-${messages[i].slice(0, 10)}`}>• {messages[i]}</Text>
    );
  }

  return (
    <Box>
      <Text>--- Messages ---</Text>
      {messageElements}
    </Box>
  );
};

export const onHomePage: OnHomePageHandler = async () => {
  const interfaceId = await snap.request({
    method: "snap_createInterface",
    params: {
      ui: (
        <Box>
          <Heading>My Snap Homepage</Heading>
          <Text>Submit a message to see it displayed below!</Text>

          <Form name="myForm">
            <Input name="messageInput" placeholder="Enter your message..." />
            <Button type="submit">Submit</Button>
          </Form>

          {renderMessages()}
        </Box>
      ),
    },
  });

  return { id: interfaceId };
};

export const onUserInput: OnUserInputHandler = async ({ id, event }) => {
  console.log("Received event:", event);

  if (event.type === UserInputEventType.FormSubmitEvent) {
    console.log("Form submitted with values:", event.value);

    const messageInput = event.value?.messageInput;

    if (messageInput && typeof messageInput === "string" && messageInput.trim()) {
      messages.push(messageInput.trim());
      console.log("Added message, total messages:", messages.length);

      // Update the interface
      await snap.request({
        method: "snap_updateInterface",
        params: {
          id,
          ui: (
            <Box>
              <Heading>My Snap Homepage</Heading>
              <Text>Submit a message to see it displayed below!</Text>

              <Form name="myForm">
                <Input name="messageInput" placeholder="Enter your message..." />
                <Button type="submit">Submit</Button>
              </Form>

              <Text>✅ Message added successfully!</Text>

              {renderMessages()}
            </Box>
          ),
        },
      });
    } else {
      console.log("Empty message, showing error");

      await snap.request({
        method: "snap_updateInterface",
        params: {
          id,
          ui: (
            <Box>
              <Heading>My Snap Homepage</Heading>
              <Text>Submit a message to see it displayed below!</Text>

              <Form name="myForm">
                <Input name="messageInput" placeholder="Enter your message..." />
                <Button type="submit">Submit</Button>
              </Form>

              <Text>❌ Please enter a message!</Text>

              {renderMessages()}
            </Box>
          ),
        },
      });
    }
  }
};