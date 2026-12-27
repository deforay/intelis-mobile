const { AndroidConfig, withAndroidColors, withAndroidStyles } = require('expo/config-plugins');

/** Android uses the accent for the text cursor, the buttons of messages, and the calendar. Without one, it is green. */
module.exports = config => {
  const withColour = withAndroidColors(config, result => {
    result.modResults = AndroidConfig.Colors.assignColorValue(result.modResults, { name: 'accent', value: config.primaryColor });
    return result;
  });
  return withAndroidStyles(withColour, result => {
    result.modResults = AndroidConfig.Styles.assignStylesValue(result.modResults, {
      add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), name: 'colorAccent', value: '@color/accent',
    });
    return result;
  });
};
