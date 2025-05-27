import type { OnHomePageHandler, OnUserInputHandler } from "@metamask/snaps-sdk";
import { UserInputEventType } from "@metamask/snaps-sdk";
import { Box, Heading, Text, Form, Input, Button, Divider } from "@metamask/snaps-sdk/jsx";

// State to store token addresses and user info
let tokenAddresses: string[] = [];
let userAddress: string | null = null;
let balanceInfo: { [address: string]: { balance: string; symbol: string; loading: boolean; error?: string } } = {};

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

// Get token balance
const getTokenBalance = async (tokenAddress: string, userAddr: string): Promise<{balance: string, symbol: string, error?: string}> => {
  try {
    console.log(`Checking token balance for ${tokenAddress}`);

    // Create the balanceOf call data
    const userAddressPadded = userAddr.slice(2).toLowerCase().padStart(64, '0');
    const data = "0x70a08231" + userAddressPadded; // balanceOf(address)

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
        const symbolHex = symbolResult.slice(2);
        if (symbolHex.length >= 64) {
          const symbolData = symbolHex.slice(64);
          let decodedSymbol = "";
          for (let i = 0; i < symbolData.length; i += 2) {
            const charCode = parseInt(symbolData.substr(i, 2), 16);
            if (charCode === 0) break;
            if (charCode >= 32 && charCode <= 126) {
              decodedSymbol += String.fromCharCode(charCode);
            }
          }
          if (decodedSymbol.length > 0) {
            symbol = decodedSymbol.slice(0, 10);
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

// Helper function to create token summary text
const getTokenSummary = (): string => {
  if (tokenAddresses.length === 0) {
    return "No tokens added yet";
  }

  let summary = `Portfolio: ${tokenAddresses.length} token(s)\n\n`;

  for (let i = 0; i < tokenAddresses.length; i++) {
    const address = tokenAddresses[i];
    const info = balanceInfo[address];

    if (info) {
      if (info.loading) {
        summary += `🔄 ${address.slice(0, 10)}... - Loading\n`;
      } else if (info.error) {
        summary += `❌ ${address.slice(0, 10)}... - Error\n`;
      } else {
        summary += `🪙 ${info.symbol}: ${info.balance}\n   ${address.slice(0, 15)}...${address.slice(-10)}\n`;
      }
    } else {
      summary += `📄 ${address.slice(0, 15)}...${address.slice(-10)}\n   Ready to check\n`;
    }
    summary += "\n";
  }

  return summary;
};

export const onHomePage: OnHomePageHandler = async () => {
  // Get user's address when homepage loads
  userAddress = await getUserAddress();

  const interfaceId = await snap.request({
    method: "snap_createInterface",
    params: {
      ui: (
        <Box>
          <Heading>🪙 Token Portfolio Manager</Heading>
          <Text>Track your ERC-20 tokens on Base Sepolia</Text>

          <Divider />

          <Text>🌐 Network: Base Sepolia (Chain ID: 84532)</Text>

          {userAddress ? (
            <Text>✅ Wallet: {userAddress.slice(0, 8)}...{userAddress.slice(-6)}</Text>
          ) : (
            <Text>❌ Wallet not connected</Text>
          )}

          <Divider />

          <Text>📝 Add Token Contract Address:</Text>

          <Form name="tokenForm">
            <Input
              name="tokenAddress"
              placeholder="0x..."
              type="text"
            />
            <Button type="submit">Add Token</Button>
          </Form>

          <Text>⚡ Quick Select:</Text>
          <Button name="addQuickToken">Add Featured Token</Button>

          <Divider />

          {tokenAddresses.length > 0 && (
            <Button name="checkAllBalances">Check Token Balances</Button>
          )}

          {userAddress && (
            <Button name="checkEth">Check ETH Balance</Button>
          )}

          <Divider />

          <Text>{getTokenSummary()}</Text>
        </Box>
      ),
    },
  });

  return { id: interfaceId };
};

export const onUserInput: OnUserInputHandler = async ({ id, event }) => {
  console.log("Event received:", event.type, event);

  try {
    if (event.type === UserInputEventType.FormSubmitEvent) {
      console.log("Form submitted:", event.value);

      const tokenAddress = event.value?.tokenAddress;
      let message = "";
      let ethBalance = "";

      if (tokenAddress && typeof tokenAddress === "string" && tokenAddress.trim().length === 42 && tokenAddress.trim().startsWith("0x")) {
        const trimmedAddress = tokenAddress.trim();

        if (!tokenAddresses.includes(trimmedAddress)) {
          tokenAddresses.push(trimmedAddress);
          message = "✅ Token added successfully!";
        } else {
          message = "⚠️ Token already exists!";
        }
      } else {
        message = "❌ Invalid address format!";
      }

      await snap.request({
        method: "snap_updateInterface",
        params: {
          id,
          ui: (
            <Box>
              <Heading>🪙 Token Portfolio Manager</Heading>
              <Text>Track your ERC-20 tokens on Base Sepolia</Text>

              <Divider />

              <Text>🌐 Network: Base Sepolia (Chain ID: 84532)</Text>

              {userAddress ? (
                <Text>✅ Wallet: {userAddress.slice(0, 8)}...{userAddress.slice(-6)}</Text>
              ) : (
                <Text>❌ Wallet not connected</Text>
              )}

              <Divider />

              <Text>📝 Add Token Contract Address:</Text>

              <Form name="tokenForm">
                <Input
                  name="tokenAddress"
                  placeholder="0x..."
                  type="text"
                />
                <Button type="submit">Add Token</Button>
              </Form>

              <Text>⚡ Quick Select:</Text>
              <Button name="addQuickToken">Add Featured Token</Button>

              <Divider />

              {tokenAddresses.length > 0 && (
                <Button name="checkAllBalances">Check Token Balances</Button>
              )}

              {userAddress && (
                <Button name="checkEth">Check ETH Balance</Button>
              )}

              <Text>📢 {message}</Text>

              <Divider />

              <Text>{getTokenSummary()}</Text>
            </Box>
          ),
        },
      });
    }

    if (event.type === UserInputEventType.ButtonClickEvent) {
      console.log("Button clicked:", event.name);

      if (event.name === "addQuickToken") {
        let message = "";

        if (!tokenAddresses.includes(QUICK_SELECT_TOKEN)) {
          tokenAddresses.push(QUICK_SELECT_TOKEN);
          message = "✅ Featured token added!";
        } else {
          message = "⚠️ Featured token already exists!";
        }

        await snap.request({
          method: "snap_updateInterface",
          params: {
            id,
            ui: (
              <Box>
                <Heading>🪙 Token Portfolio Manager</Heading>
                <Text>Track your ERC-20 tokens on Base Sepolia</Text>

                <Divider />

                <Text>🌐 Network: Base Sepolia (Chain ID: 84532)</Text>

                {userAddress ? (
                  <Text>✅ Wallet: {userAddress.slice(0, 8)}...{userAddress.slice(-6)}</Text>
                ) : (
                  <Text>❌ Wallet not connected</Text>
                )}

                <Divider />

                <Text>📝 Add Token Contract Address:</Text>

                <Form name="tokenForm">
                  <Input
                    name="tokenAddress"
                    placeholder="0x..."
                    type="text"
                  />
                  <Button type="submit">Add Token</Button>
                </Form>

                <Text>⚡ Quick Select:</Text>
                <Button name="addQuickToken">Add Featured Token</Button>

                <Divider />

                {tokenAddresses.length > 0 && (
                  <Button name="checkAllBalances">Check Token Balances</Button>
                )}

                {userAddress && (
                  <Button name="checkEth">Check ETH Balance</Button>
                )}

                <Text>📢 {message}</Text>

                <Divider />

                <Text>{getTokenSummary()}</Text>
              </Box>
            ),
          },
        });
      }

      if (event.name === "checkAllBalances" && userAddress) {
        await snap.request({
          method: "snap_updateInterface",
          params: {
            id,
            ui: (
              <Box>
                <Heading>🪙 Token Portfolio Manager</Heading>
                <Text>🔄 Checking token balances...</Text>
                <Text>Please wait while we fetch your token information.</Text>
              </Box>
            ),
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
              error: "Failed to fetch balance"
            };
          }
        }

        await snap.request({
          method: "snap_updateInterface",
          params: {
            id,
            ui: (
              <Box>
                <Heading>🪙 Token Portfolio Manager</Heading>
                <Text>Track your ERC-20 tokens on Base Sepolia</Text>

                <Divider />

                <Text>🌐 Network: Base Sepolia (Chain ID: 84532)</Text>

                {userAddress ? (
                  <Text>✅ Wallet: {userAddress.slice(0, 8)}...{userAddress.slice(-6)}</Text>
                ) : (
                  <Text>❌ Wallet not connected</Text>
                )}

                <Divider />

                <Text>📝 Add Token Contract Address:</Text>

                <Form name="tokenForm">
                  <Input
                    name="tokenAddress"
                    placeholder="0x..."
                    type="text"
                  />
                  <Button type="submit">Add Token</Button>
                </Form>

                <Text>⚡ Quick Select:</Text>
                <Button name="addQuickToken">Add Featured Token</Button>

                <Divider />

                {tokenAddresses.length > 0 && (
                  <Button name="checkAllBalances">Refresh Balances</Button>
                )}

                {userAddress && (
                  <Button name="checkEth">Check ETH Balance</Button>
                )}

                <Text>📢 ✅ Balances updated!</Text>

                <Divider />

                <Text>{getTokenSummary()}</Text>
              </Box>
            ),
          },
        });
      }

      if (event.name === "checkEth" && userAddress) {
        const ethBalance = await getEthBalance(userAddress);

        await snap.request({
          method: "snap_updateInterface",
          params: {
            id,
            ui: (
              <Box>
                <Heading>🪙 Token Portfolio Manager</Heading>
                <Text>Track your ERC-20 tokens on Base Sepolia</Text>

                <Divider />

                <Text>🌐 Network: Base Sepolia (Chain ID: 84532)</Text>
                <Text>✅ Wallet: {userAddress.slice(0, 8)}...{userAddress.slice(-6)}</Text>
                <Text>💰 ETH Balance: {ethBalance} ETH</Text>

                <Divider />

                <Text>📝 Add Token Contract Address:</Text>

                <Form name="tokenForm">
                  <Input
                    name="tokenAddress"
                    placeholder="0x..."
                    type="text"
                  />
                  <Button type="submit">Add Token</Button>
                </Form>

                <Text>⚡ Quick Select:</Text>
                <Button name="addQuickToken">Add Featured Token</Button>

                <Divider />

                {tokenAddresses.length > 0 && (
                  <Button name="checkAllBalances">Check Token Balances</Button>
                )}

                <Button name="checkEth">Refresh ETH Balance</Button>

                <Text>📢 ✅ ETH balance loaded!</Text>

                <Divider />

                <Text>{getTokenSummary()}</Text>
              </Box>
            ),
          },
        });
      }
    }
  } catch (error) {
    console.error("Error in onUserInput:", error);

    // Fallback simple UI in case of error
    await snap.request({
      method: "snap_updateInterface",
      params: {
        id,
        ui: (
          <Box>
            <Heading>Token Portfolio Manager</Heading>
            <Text>Error occurred. Please try again.</Text>
            <Button name="addQuickToken">Add Featured Token</Button>
          </Box>
        ),
      },
    });
  }
};