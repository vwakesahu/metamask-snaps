import type { OnHomePageHandler, OnUserInputHandler } from "@metamask/snaps-sdk";
import { UserInputEventType } from "@metamask/snaps-sdk";
import { Box, Heading, Text, Form, Input, Button } from "@metamask/snaps-sdk/jsx";

// State to store token addresses and user info
let tokenAddresses: string[] = [];
let userAddress: string | null = null;
let balanceInfo: { [address: string]: { balance: string; symbol: string; loading: boolean; error?: string } } = {};

// Base Sepolia Chain ID
const BASE_SEPOLIA_CHAIN_ID = "0x14a34"; // 84532 in hex

// Predefined token address
const QUICK_SELECT_TOKEN = "0xAF33ADd7918F685B2A82C1077bd8c07d220FFA04";

// Helper function to get user's address
const getUserAddress = async (): Promise<string | null> => {
  try {
    const accounts = await ethereum.request({
      method: "eth_requestAccounts",
    }) as string[];

    return accounts.length > 0 ? accounts[0] : null;
  } catch (error) {
    console.error("Failed to get user address:", error);
    return null;
  }
};

// Check ETH balance
const getEthBalance = async (address: string): Promise<string> => {
  try {
    const balance = await ethereum.request({
      method: "eth_getBalance",
      params: [address, "latest"],
    }) as string;

    const balanceInEth = (parseInt(balance, 16) / Math.pow(10, 18)).toFixed(6);
    return balanceInEth;
  } catch (error) {
    console.error("Failed to get ETH balance:", error);
    return "Error";
  }
};

// Get token balance - simplified approach
const getTokenBalance = async (tokenAddress: string, userAddr: string): Promise<{balance: string, symbol: string, error?: string}> => {
  try {
    console.log(`Checking token balance for ${tokenAddress}`);

    // Create the balanceOf call data
    const userAddressPadded = userAddr.slice(2).toLowerCase().padStart(64, '0');
    const data = "0x70a08231" + userAddressPadded; // balanceOf(address)

    console.log(`Call data: ${data}`);

    const balanceResult = await ethereum.request({
      method: "eth_call",
      params: [
        {
          to: tokenAddress,
          data: data,
        },
        "latest",
      ],
    }) as string;

    console.log(`Balance result: ${balanceResult}`);

    if (!balanceResult || balanceResult === "0x") {
      return { balance: "0", symbol: "TOKEN", error: "No response from contract" };
    }

    // Convert hex to decimal (assume 18 decimals)
    const balanceInt = parseInt(balanceResult, 16);
    const balanceFormatted = (balanceInt / Math.pow(10, 18)).toFixed(6);

    // Try to get token symbol
    let symbol = "TOKEN";
    try {
      const symbolResult = await ethereum.request({
        method: "eth_call",
        params: [
          {
            to: tokenAddress,
            data: "0x95d89b41", // symbol()
          },
          "latest",
        ],
      }) as string;

      if (symbolResult && symbolResult !== "0x") {
        // Simple symbol decoding (first try)
        const symbolHex = symbolResult.slice(2);
        if (symbolHex.length >= 64) {
          const symbolData = symbolHex.slice(64); // Skip length prefix
          let decodedSymbol = "";
          for (let i = 0; i < symbolData.length; i += 2) {
            const charCode = parseInt(symbolData.substr(i, 2), 16);
            if (charCode === 0) break;
            if (charCode >= 32 && charCode <= 126) { // printable ASCII
              decodedSymbol += String.fromCharCode(charCode);
            }
          }
          if (decodedSymbol.length > 0) {
            symbol = decodedSymbol.slice(0, 10); // Limit length
          }
        }
      }
    } catch (symbolError) {
      console.log("Could not get symbol, using TOKEN");
    }

    return { balance: balanceFormatted, symbol };

  } catch (error) {
    console.error("Token balance error:", error);
    return {
      balance: "Error",
      symbol: "ERROR",
      error: error instanceof Error ? error.message : "Unknown error"
    };
  }
};

// Helper function to add a token address
const addTokenAddress = (address: string): { success: boolean; message: string } => {
  // Validate token address format
  const isValidAddress = address &&
    typeof address === "string" &&
    address.trim().length === 42 &&
    address.trim().startsWith("0x");

  if (!isValidAddress) {
    return { success: false, message: "❌ Invalid address format! Please enter a valid Ethereum address (0x...)" };
  }

  const trimmedAddress = address.trim();

  // Check if address already exists
  if (tokenAddresses.includes(trimmedAddress)) {
    return { success: false, message: "⚠️ This token address already exists!" };
  }

  tokenAddresses.push(trimmedAddress);
  console.log("Added token address, total:", tokenAddresses.length);
  return { success: true, message: "✅ Token contract address added! Click 'Check Token Balances' to load balances." };
};

// Helper function to render token addresses
const renderTokenAddresses = () => {
  if (tokenAddresses.length === 0) return null;

  const tokenElements = [];
  for (let i = 0; i < tokenAddresses.length; i++) {
    const address = tokenAddresses[i];
    const info = balanceInfo[address];

    let displayText;
    if (info) {
      if (info.loading) {
        displayText = `🔄 ${address.slice(0, 10)}... - Loading...`;
      } else if (info.error) {
        displayText = `❌ ${address.slice(0, 10)}... - ${info.error}`;
      } else {
        displayText = `🪙 ${info.symbol}: ${info.balance} (${address.slice(0, 10)}...)`;
      }
    } else {
      displayText = `📄 ${address.slice(0, 10)}... - Click "Check Balances" to load`;
    }

    tokenElements.push(
      <Text key={`token-${i}-${address.slice(0, 10)}`}>
        {displayText}
      </Text>
    );
  }

  return (
    <Box>
      <Text>--- Token Contract Addresses ---</Text>
      {tokenElements}
    </Box>
  );
};

// Helper function to build main UI
const buildMainUI = (message?: string, showEthBalance?: string) => (
  <Box>
    <Heading>Token Address Manager</Heading>
    <Text>Network: Base Sepolia (Chain ID: 84532)</Text>

    {userAddress ? (
      <Text>Connected: {userAddress.slice(0, 6)}...{userAddress.slice(-4)}</Text>
    ) : (
      <Text>❌ Not connected to wallet</Text>
    )}

    {showEthBalance && (
      <Text>ETH Balance: {showEthBalance} ETH</Text>
    )}

    <Text>Enter a token contract address:</Text>

    <Form name="tokenForm">
      <Input
        name="tokenAddress"
        placeholder="0x..."
        type="text"
      />
      <Button type="submit">Add Token Address</Button>
    </Form>

    {/* Quick select option */}
    <Box>
      <Text>Or select a predefined token:</Text>
      <Button name="quickSelectToken">
        🚀 Add Token: {QUICK_SELECT_TOKEN.slice(0, 10)}...{QUICK_SELECT_TOKEN.slice(-4)}
      </Button>
    </Box>

    {tokenAddresses.length > 0 && (
      <Button name="checkBalances">Check Token Balances</Button>
    )}

    {userAddress && (
      <Button name="checkEthBalance">Check ETH Balance</Button>
    )}

    {message && <Text>{message}</Text>}

    {renderTokenAddresses()}
  </Box>
);

export const onHomePage: OnHomePageHandler = async () => {
  // Get user's address when homepage loads
  userAddress = await getUserAddress();

  const interfaceId = await snap.request({
    method: "snap_createInterface",
    params: {
      ui: buildMainUI(),
    },
  });

  return { id: interfaceId };
};

export const onUserInput: OnUserInputHandler = async ({ id, event }) => {
  console.log("Received event:", event);

  if (event.type === UserInputEventType.FormSubmitEvent) {
    console.log("Form submitted with values:", event.value);

    const tokenAddress = event.value?.tokenAddress;
    const result = addTokenAddress(tokenAddress);

    // Update UI with result
    await snap.request({
      method: "snap_updateInterface",
      params: {
        id,
        ui: buildMainUI(result.message),
      },
    });
  }

  // Handle button clicks
  if (event.type === UserInputEventType.ButtonClickEvent) {
    console.log("Button clicked:", event.name);

    if (event.name === "quickSelectToken") {
      const result = addTokenAddress(QUICK_SELECT_TOKEN);

      // Update UI with result
      await snap.request({
        method: "snap_updateInterface",
        params: {
          id,
          ui: buildMainUI(result.message),
        },
      });
    }

    if (event.name === "checkEthBalance" && userAddress) {
      await snap.request({
        method: "snap_updateInterface",
        params: {
          id,
          ui: buildMainUI("🔄 Checking ETH balance..."),
        },
      });

      try {
        const ethBalance = await getEthBalance(userAddress);
        await snap.request({
          method: "snap_updateInterface",
          params: {
            id,
            ui: buildMainUI("✅ ETH balance loaded!", ethBalance),
          },
        });
      } catch (error) {
        await snap.request({
          method: "snap_updateInterface",
          params: {
            id,
            ui: buildMainUI("❌ Failed to get ETH balance"),
          },
        });
      }
    }

    if (event.name === "checkBalances" && userAddress) {
      await snap.request({
        method: "snap_updateInterface",
        params: {
          id,
          ui: buildMainUI("🔄 Checking token balances..."),
        },
      });

      // Check each token balance
      for (const address of tokenAddresses) {
        balanceInfo[address] = { balance: "", symbol: "", loading: true };

        try {
          const tokenInfo = await getTokenBalance(address, userAddress);
          balanceInfo[address] = {
            balance: tokenInfo.balance,
            symbol: tokenInfo.symbol,
            loading: false,
            error: tokenInfo.error
          };
        } catch (error) {
          balanceInfo[address] = {
            balance: "Error",
            symbol: "ERROR",
            loading: false,
            error: "Failed to fetch"
          };
        }
      }

      await snap.request({
        method: "snap_updateInterface",
        params: {
          id,
          ui: buildMainUI("✅ Token balance check completed!"),
        },
      });
    }
  }
};