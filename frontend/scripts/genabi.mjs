#!/usr/bin/env node

/**
 * Generate ABI and address files for frontend
 * Automatically reads from hardhat-deploy deployments directory
 * Skips contracts that haven't been deployed
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Paths
const ROOT_DIR = path.resolve(__dirname, "../..");
const DEPLOYMENTS_DIR = path.join(ROOT_DIR, "deployments");
const ARTIFACTS_DIR = path.join(ROOT_DIR, "artifacts");
const FRONTEND_ABI_DIR = path.join(ROOT_DIR, "frontend", "abi");

// Chain IDs
const SEPOLIA_CHAIN_ID = 11155111;

// Ensure frontend/abi directory exists
if (!fs.existsSync(FRONTEND_ABI_DIR)) {
  fs.mkdirSync(FRONTEND_ABI_DIR, { recursive: true });
}

/**
 * Read deployment information from hardhat-deploy
 */
function getDeployments() {
  const deployments = {};
  
  if (!fs.existsSync(DEPLOYMENTS_DIR)) {
    console.log("⚠️  Deployments directory not found. No deployments to process.");
    return deployments;
  }

  // Get all network directories
  const networks = fs.readdirSync(DEPLOYMENTS_DIR, { withFileTypes: true })
    .filter(dirent => dirent.isDirectory())
    .map(dirent => dirent.name);

  for (const network of networks) {
    const networkDir = path.join(DEPLOYMENTS_DIR, network);
    const files = fs.readdirSync(networkDir)
      .filter(file => file.endsWith(".json"));

    for (const file of files) {
      const contractName = path.basename(file, ".json");
      const deploymentPath = path.join(networkDir, file);
      
      try {
        const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
        
        // Skip if no address (not deployed)
        if (!deployment.address) {
          console.log(`⚠️  Skipping ${contractName} on ${network}: No address found`);
          continue;
        }
        
        if (!deployments[contractName]) {
          deployments[contractName] = {};
        }
        
        const chainId = deployment.chainId || getChainIdFromNetwork(network);
        if (!chainId) {
          console.warn(`⚠️  Could not determine chain ID for ${contractName} on ${network}, skipping`);
          continue;
        }
        
        deployments[contractName][network] = {
          address: deployment.address,
          chainId: chainId,
        };
      } catch (error) {
        console.warn(`⚠️  Failed to read deployment ${file} from ${network}:`, error.message);
      }
    }
  }

  return deployments;
}

/**
 * Get chain ID from network name
 */
function getChainIdFromNetwork(network) {
  const chainIdMap = {
    sepolia: SEPOLIA_CHAIN_ID,
    hardhat: 31337,
    anvil: 31337,
    localhost: 31337,
  };
  return chainIdMap[network] || null;
}

/**
 * Read ABI from artifacts
 */
function getABI(contractName) {
  const artifactPath = path.join(
    ARTIFACTS_DIR,
    "contracts",
    `${contractName}.sol`,
    `${contractName}.json`
  );

  if (!fs.existsSync(artifactPath)) {
    // Try alternative path structure
    const altPath = path.join(ARTIFACTS_DIR, `${contractName}.sol`, `${contractName}.json`);
    if (fs.existsSync(altPath)) {
      const artifact = JSON.parse(fs.readFileSync(altPath, "utf8"));
      return artifact.abi;
    }
    return null;
  }

  try {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    return artifact.abi;
  } catch (error) {
    console.warn(`⚠️  Failed to read ABI for ${contractName}:`, error.message);
    return null;
  }
}

/**
 * Generate ABI file
 */
function generateABIFile(contractName, abi) {
  const abiPath = path.join(FRONTEND_ABI_DIR, `${contractName}ABI.ts`);
  const content = `// Auto-generated ABI file
// Do not edit manually

export const ${contractName}ABI = ${JSON.stringify(abi, null, 2)} as const;
`;
  fs.writeFileSync(abiPath, content, "utf8");
  console.log(`✅ Generated ABI: ${abiPath}`);
}

/**
 * Generate addresses file with chain ID mapping
 */
function generateAddressesFile(contractName, deployments) {
  const addressesPath = path.join(FRONTEND_ABI_DIR, `${contractName}Addresses.ts`);
  
  // Build addresses object with chain ID as key
  const addressesByChainId = {};
  
  for (const [network, deployment] of Object.entries(deployments[contractName] || {})) {
    if (deployment && deployment.address && deployment.chainId) {
      addressesByChainId[deployment.chainId] = {
        address: deployment.address,
        network: network,
      };
    }
  }

  // If no deployments found, create empty file
  if (Object.keys(addressesByChainId).length === 0) {
    const emptyContent = `// Auto-generated addresses file
// No deployments found for ${contractName}
// Deploy the contract first, then run this script again

export const ${contractName}Addresses: Record<number, { address: string; network: string }> = {};
`;
    fs.writeFileSync(addressesPath, emptyContent, "utf8");
    console.log(`⚠️  No deployments found for ${contractName}, created empty addresses file`);
    return;
  }

  // Convert chain ID keys from strings to numbers for proper TypeScript typing
  const addressesWithNumericKeys = {};
  for (const [chainIdStr, info] of Object.entries(addressesByChainId)) {
    const chainId = parseInt(chainIdStr, 10);
    addressesWithNumericKeys[chainId] = info;
  }

  const content = `// Auto-generated addresses file
// Do not edit manually
// Chain ID -> Address mapping

export const ${contractName}Addresses: Record<number, { address: \`0x\${string}\`; network: string }> = ${JSON.stringify(addressesWithNumericKeys, null, 2)};
`;
  
  fs.writeFileSync(addressesPath, content, "utf8");
  console.log(`✅ Generated addresses: ${addressesPath}`);
  console.log(`   Found deployments on ${Object.keys(addressesByChainId).length} network(s)`);
}

/**
 * Main function
 */
function main() {
  console.log("🚀 Generating ABI and address files for frontend...\n");

  // Get all deployments
  const deployments = getDeployments();
  
  if (Object.keys(deployments).length === 0) {
    console.log("⚠️  No deployments found. Deploy contracts first.");
    return;
  }

  // Process each contract
  for (const contractName of Object.keys(deployments)) {
    console.log(`\n📦 Processing ${contractName}...`);
    
    // Get ABI
    const abi = getABI(contractName);
    if (!abi) {
      console.log(`⚠️  Skipping ${contractName}: ABI not found. Compile contracts first.`);
      continue;
    }

    // Generate ABI file
    generateABIFile(contractName, abi);

    // Generate addresses file
    generateAddressesFile(contractName, deployments);
  }

  console.log("\n✨ Done! ABI and address files generated in frontend/abi/");
  
  // Check for Sepolia deployment
  const sepoliaDeployments = Object.values(deployments).some(
    contract => contract.sepolia && contract.sepolia.chainId === SEPOLIA_CHAIN_ID
  );
  
  if (sepoliaDeployments) {
    console.log(`✅ Sepolia (chain ID ${SEPOLIA_CHAIN_ID}) deployments found and included.`);
  } else {
    console.log(`⚠️  No Sepolia deployments found. Deploy to Sepolia to include chain ID ${SEPOLIA_CHAIN_ID} addresses.`);
  }
}

// Run main
main();

