const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// iCloud left a second, large dependency-tree backup in this project. It is
// not part of the app and must stay out of Metro's file crawl and watch list.
config.resolver.blockList = [
  ...(Array.isArray(config.resolver.blockList)
    ? config.resolver.blockList
    : [config.resolver.blockList]),
  /node_modules\.icloud-duplicates-backup(?:[\\/]|$)/,
];

module.exports = config;
