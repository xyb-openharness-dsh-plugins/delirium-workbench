/**
 * 身份常量：插件 id、API 前缀、数据根目录名、UI 入口（谵妄/急性意识改变 Delirium · 小清神宝 DeliriumPal · CX-010）。
 * `PLUGIN_ID` 必须与 cordis.patch.yml 的 insert id 一致（delirium-main）。
 * `API_PREFIX` 必须为包名 slug（delirium-workbench）子串，保证路由同源不碰撞。
 */
export const PLUGIN_ID = 'delirium-main';
export const PACKAGE_NAME = '@xyb-community/delirium-workbench';
export const API_PREFIX = 'delirium';
export const HOME_DIR = 'delirium';
export const DB_FILE = 'delirium_workbench.sqlite';
export const UI_ENTRY = 'index.html';
export const DEV_PORT = 7840;
