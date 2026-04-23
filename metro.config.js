const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Required so Metro can resolve Supabase's CommonJS modules
config.resolver.sourceExts.push('cjs');

module.exports = config;
