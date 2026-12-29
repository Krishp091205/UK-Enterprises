import { describe, expect, it } from 'vitest'
import { botBlock } from '@/lib/security/bots'

const browser = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'

describe('botBlock', () => {
  it('lets people, search engines and plain tools through', () => {
    for (const [path, ua] of [['/', browser], ['/catalogue', 'Mozilla/5.0 (compatible; Googlebot/2.1)'], ['/stone/abc', 'curl/8.5.0'], ['/login', null], ['/robots.txt', 'Bingbot'], ['/seller/new', browser], ['/environment', browser], ['/php-guide', browser]] as const)
      expect(botBlock(path, ua)).toBeNull()
  })
  it('refuses named attack tools', () => {
    for (const ua of ['sqlmap/1.8', 'Mozilla/5.00 (Nikto/2.5.0)', 'Nuclei - Open-source project', 'WPScan v3.8', 'Fuzz Faster U Fool v2.1 ffuf']) expect(botBlock('/', ua)).toBe(403)
  })
  it('answers scanner probe paths with not found', () => {
    for (const p of ['/.env', '/.git/config', '/wp-login.php', '/wp-admin/', '/phpmyadmin/', '/index.php', '/backup.sql', '/cgi-bin/test', '/vendor/phpunit/x', '/actuator/health', '/.ENV', '/.svn/entries', '/.htaccess', '/.vscode/sftp.json', '/config.ini', '/db.sql.old']) expect(botBlock(p, browser)).toBe(404)
  })
})
