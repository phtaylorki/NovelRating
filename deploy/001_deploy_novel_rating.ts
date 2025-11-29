import { HardhatRuntimeEnvironment } from "hardhat/types";
import { DeployFunction } from "hardhat-deploy/types";

const deployNovelRating: DeployFunction = async function (
  hre: HardhatRuntimeEnvironment
) {
  const { deployments, getNamedAccounts } = hre;
  const { deploy } = deployments;
  const { deployer } = await getNamedAccounts();

  await deploy("NovelRating", {
    from: deployer,
    args: [],
    log: true,
    waitConfirmations: 1,
  });
};

export default deployNovelRating;
deployNovelRating.tags = ["NovelRating"];

