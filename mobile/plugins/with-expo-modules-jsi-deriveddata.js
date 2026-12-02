const { withPodfile } = require('@expo/config-plugins');

const marker = '# REPPD: build ExpoModulesJSI outside File Provider storage';

module.exports = function withExpoModulesJSIDerivedData(config) {
  return withPodfile(config, (config) => {
    if (config.modResults.contents.includes(marker)) {
      return config;
    }

    const injection = `
    ${marker}
    expo_modules_jsi = installer.pods_project.targets.find { |target| target.name == 'ExpoModulesJSI' }
    if expo_modules_jsi
      build_phase = expo_modules_jsi.shell_script_build_phases.find do |phase|
        phase.name == '[CP-User] Build ExpoModulesJSI xcframework'
      end
      if build_phase
        build_phase.shell_script = "/bin/bash \\\"#{File.expand_path('../scripts/build-expo-modules-jsi.sh', __dir__)}\\\""
      end
    end
`;

    const finalPodfileBlock = /\n  end\nend\s*$/;
    if (!finalPodfileBlock.test(config.modResults.contents)) {
      throw new Error('Could not find the end of the generated Podfile post_install block.');
    }

    config.modResults.contents = config.modResults.contents.replace(
      finalPodfileBlock,
      (block) => `${injection}${block}`,
    );
    return config;
  });
};
