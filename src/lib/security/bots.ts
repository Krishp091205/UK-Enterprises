// Attack scanners that name themselves, and paths only scanners ask for (this is a Next.js site with no PHP or WordPress).
const TOOLS = /sqlmap|nikto|nmap|masscan|zgrab|nuclei|acunetix|wpscan|dirbuster|gobuster|feroxbuster|ffuf|wfuzz|hydra|netsparker|jorgee|zmeu/i
const PROBES = /^\/(?:\.env|\.git|\.svn|\.hg|\.aws|\.ssh|\.ds_store|\.ht(?:access|passwd)|\.vscode|\.idea|wp-|wordpress|phpmyadmin|pma|cgi-bin|vendor\/phpunit|actuator|server-status|xmlrpc\.php)|\.(?:php|asp|aspx|jsp|cgi|env|bak|sql|ini|old|swp)$/i

/** 403 for a named attack tool, 404 for a scanner's probe path, otherwise null. */
export function botBlock(path: string, userAgent: string | null): 403 | 404 | null {
  if (userAgent && TOOLS.test(userAgent)) return 403
  if (PROBES.test(path)) return 404
  return null
}
