export const ElectronRuntime = { initialize() {}, updateZoom() {}, isActive: false };
export const SteamRuntime = { initialize() {}, isActive: false, get hasUnlockedAchievement() { return () => false; }, activateAchievement() {}, purchaseIAP() {}, ipcRenderer: null };
export const SteamFunctions = new Proxy({}, { get: () => () => {} });
export default {};
