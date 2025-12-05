# Civilization: AI-Powered Diplomatic Strategy Game

Civilization is an innovative game that revolutionizes the way players engage in diplomacy through the use of **Zama's Fully Homomorphic Encryption (FHE) technology**. In this unique game setting, players control AI agents equipped with encrypted directives to conduct negotiations and strategies, allowing for a whole new level of deep, strategic gameplay.

## Solving the Diplomacy Dilemma

The complex nature of diplomacy in strategy games often leads to frustrating experiences where players must manually manage interactions and negotiations. This manual approach limits the depth of strategy and can lead to repetitive gameplay. Players need a solution that frees them from these burdens, offering engaging and dynamic interactions without the tedious overhead of micromanagement.

## The FHE Solution

Leveraging **Zama's Fully Homomorphic Encryption**, Civilization transforms the traditional diplomatic gameplay by empowering players to delegate diplomatic tasks to AI agents. These encrypted AI agents perform negotiations based on user-defined objectives, allowing players to engage in high-stakes strategy while maintaining confidentiality and security. Using Zama's open-source libraries like **Concrete** and the **zama-fhe SDK**, the game ensures that sensitive player directives remain private while still enabling complex interactions between players’ AI.

## Key Features

- **Encrypted Diplomatic Commands**: Players set their AI agents with specific encrypted diplomatic commands, ensuring privacy in strategies.
- **AI Negotiation & Strategy**: AI agents negotiate and strategize with one another autonomously, allowing for more adaptive gameplay.
- **Dynamic Game Environment**: The game features an evolving environment that reacts to AI interactions, enhancing replayability and strategic depth.
- **Diplomatic Event Logging**: Players can review a comprehensive log of diplomatic events to better understand the dynamics of their AI interactions.
- **High Strategic Depth**: Designed for players who love strategy, the game invites experimentation and tactical planning.

## Technology Used

The technology stack powering Civilization includes:

- **Zama's Fully Homomorphic Encryption SDK**: Core technology for secure computation.
- **Node.js**: JavaScript runtime for server-side programming.
- **Hardhat**: Ethereum development framework for testing and deploying smart contracts.
- **Solidity**: Smart contract programming language ensuring secure transaction handling.
  
## Directory Structure

```plaintext
Civ_AI_Diplomacy_Fhe/
├── contracts/
│   └── Civ_AI_Diplomacy_Fhe.sol
├── src/
│   ├── ai/
│   │   └── negotiation.js
│   └── diplomacy/
│       └── diplomacyManager.js
├── scripts/
│   └── deploy.js
├── test/
│   └── contract.test.js
├── package.json
└── README.md
```

## Installation Guide

To get started with Civilization, make sure you have the following dependencies installed:

1. **Node.js**: Ensure you have Node.js installed on your machine.
2. **Hardhat**: Set up Hardhat as your development environment.

Once you have these prerequisites, follow these steps:

1. **Navigate to the project directory**: Use your terminal to navigate to the folder where you have downloaded the project.
2. **Install dependencies**:
   ```bash
   npm install
   ```
   This command will fetch all required libraries, including the Zama FHE libraries needed for secure diplomatic operations.

## Build & Run Guide

To compile, test, and run the Civilization game, use the following commands:

1. **Compile the smart contracts**:
   ```bash
   npx hardhat compile
   ```

2. **Run tests to ensure everything is functioning correctly**:
   ```bash
   npx hardhat test
   ```

3. **Deploy the smart contracts to your local blockchain**:
   ```bash
   npx hardhat run scripts/deploy.js
   ```

4. **Start the game**:
   After deployment, you can run the front-end server or connect to the deployed contracts using the relevant scripts in the `src` directory.

## Example Usage

Here’s a simple example of how to initialize an AI agent with encrypted commands:

```javascript
const { initializeAI } = require('./src/ai/negotiation');
const { encryptCommand } = require('./src/diplomacy/diplomacyManager');

const playerObjectives = {
  peaceTreaty: true,
  tradeAgreement: true,
};

const encryptedCommand = encryptCommand(playerObjectives);
const aiAgent = initializeAI(encryptedCommand);

console.log(`AI Agent Initialized: ${aiAgent}`);
```

In this example, we define the player's objectives and then encrypt them before initializing the AI agent. This demonstrates how players can set up their diplomatic strategy while keeping their directives secure.

## Acknowledgements

This project is **Powered by Zama**, whose pioneering work in **Fully Homomorphic Encryption** and open-source tools has made it feasible to create confidential blockchain applications like Civilization. We extend our heartfelt thanks to the Zama team for their contributions, which allow us to push the boundaries of immersive, strategic gameplay while maintaining the utmost security and privacy.