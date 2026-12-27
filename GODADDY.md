# Connect Grow Wealth Research to the client's GoDaddy domain

GoDaddy holds the domain registration. The hosting plan controls the Next.js runtime and the database. You can keep the domain at GoDaddy with either hosting arrangement.

## 1. Choose the deployment path

| Client's existing products | Steps |
|---|---|
| GoDaddy domain with Hostinger Web app | Use [HOSTINGER.md](HOSTINGER.md) for the application and MySQL. Then use sections 3 and 4 below for the domain. |
| GoDaddy domain and an active GoDaddy Node.js hosting option | Use section 2. Choose the client's existing domain in the app settings. When DNS is already connected, proceed to section 4. |
| GoDaddy domain and an application at a different provider | Keep the app and database in place. Use that host's DNS targets in section 3. |
| Domain only, or unclear invoice | Check the actual hosting account before changing DNS. A domain registration by itself provides no application server or MySQL login. |

For an already working deployment on the correct domain, update the existing project with the supplied ZIP. Keep the private environment variables, database and DNS unchanged. Back up the website and database before deployment. The logo update needs no database migration. The example domains in this guide are placeholders.

## 2. Deploy if GoDaddy also hosts the app

1. Open the client's GoDaddy product dashboard. Identify the active Web Hosting or Node.js Hosting plan and select its Node.js app controls. Confirm the app allowance, MySQL availability and runtime before agreeing to any additional purchase. If a project already exists, keep its secrets and data. Skip the initial owner setup.
2. For a new installation extract a separate copy on Sanjay's trusted computer. Use Node.js 22.18 or later in the 22.x line, or Node.js 24. Run npm ci followed by npm run setup. Enter Sanjay's private administrator email. Keep the generated password and authenticator recovery key in a password manager and enrol the QR code. Never put the resulting private .env file into a public directory or the source ZIP.
3. Open Node.js Hosting → Upload ZIP, or Upload New Code in the existing application. Upload the original ZIP with package.json at the root. The Next.js app builds with npm run build and starts with npm start. Let the host provide PORT. A static upload to public_html cannot execute these API routes.
4. In the app settings enter the generated private configuration through the environment variables or secrets controls. Set APP_URL to the actual HTTPS preview origin for staging. Use PAYMENT_MODE=mock, KYC_PROVIDER=disabled and PUBLIC_INDEXING=false while testing. Keep live payment keys empty.
5. Open the app's Database panel. Check whether managed MySQL is available for this deployment. A preview may have different database access from a published app. If the host supplies a mysql:// connection URI, use it as DATABASE_URL. Otherwise enter the individual settings below. Omit empty database variables from the deployed settings. Keep any working managed connection.
6. For a separate GoDaddy Web Hosting (cPanel) database use My Products → Web Hosting → Manage → cPanel Admin → Databases → MySQL Database Wizard. Only do this if the Node application can access that database. For a new database, create a dedicated user, assign it and use the complete names including account prefixes. GoDaddy documents localhost for the same cPanel server. A separately managed Node app may have a different database endpoint. Confirm connectivity and verified TLS with the host before connecting across services.
7. Restart the application and visit /api/health. The first configured request creates the required tables. In the app's domain settings choose the existing domain registered at GoDaddy. Review proposed DNS changes and preserve the client's existing email settings. If the connection completes automatically, skip manual DNS edits.

### Example for individual database fields

Leave DATABASE_URL empty or unset if entering these fields. A non-empty URL takes priority. Replace every placeholder privately with the actual connection details.

~~~dotenv
DB_HOST=host_from_database_panel
DB_PORT=3306
DB_NAME=full_database_name
DB_USER=full_database_user
DB_PASSWORD=private_database_password
DB_SSL=true
DB_POOL_SIZE=4
~~~

Set DB_SSL=false only for a trusted local connection without TLS. Use verified TLS for a remote host. The database user needs CREATE, SELECT, INSERT, UPDATE and DELETE on the dedicated database. Keep database credentials out of domain settings and browser code.

## 3. Point a GoDaddy domain to an external app host

1. Test on a temporary URL first. Add the existing domain to that application. In Hostinger select Websites → Connect → Connect via DNS record. Copy the exact values the host displays for this app. An IP address from a sample or another account will point visitors to the wrong site.
2. Check which nameservers are active. With GoDaddy nameservers open [GoDaddy Domain Portfolio](https://dcc.godaddy.com/control/portfolio), select the domain, then choose DNS → DNS Records. For custom nameservers edit the active provider's DNS zone.
3. Save the current zone and record the old web targets for rollback. Check the effect on any existing site, forwarding and mail routed through the root domain. Coordinate the switchover with the owner.
4. For Hostinger's DNS record option, set the A records for @ and www to the address shown by the host. If another host specifies a CNAME for www, use that target instead of an A record at www. Resolve only conflicting web records for those hostnames, including obsolete IPv6 addresses. Never publish an A record and CNAME at the same name.
5. Keep the active nameservers and all unrelated mail and verification records, including MX, SPF, DKIM and DMARC. Check the host's connection status. Allow DNS to update, verify the certificates for the main and www addresses and test the existing email service.

## 4. Check the final domain

- Set APP_URL at the application host to the exact public origin, for example APP_URL=https://example.in. Replace the entire example with the real domain. Include www only if that is the preferred hostname. Add no path. Redirect the other hostname to this address at the host, then redeploy. A mismatched origin leads to HTTP 403 on forms.
- Open /api/health over HTTPS. Look for status ok, database connected and paidAccess false. For a 503 check private server logs, the database assignment and the administrator settings.
- At /login expand Super Admin sign-in. Confirm Sanjay Gupta, the address, complaint contacts, disclosures and all prices. Create one staging enquiry in a private browser, verify it at /admin/leads and confirm it survives a restart.
- Check both hostnames, the mobile menu, sign-in, password recovery and notifications. Update any reminder scheduler or test webhook destinations if the hostname changed. Re-enable browser push on the new domain if needed.
- Keep test records separate from public data. Read [OPERATIONS.md](OPERATIONS.md) and complete the business and compliance review before public enquiries. Use PAYMENT_MODE=off and KYC_PROVIDER=disabled for the public enquiry site. Payment collection and paid access remain disabled.
- Keep the old service available until checks pass. If the switch fails, restore the old web records, APP_URL and previous deployment.

## Official setup references

- [GoDaddy DNS](https://www.godaddy.com/en-in/help/manage-dns-records-680) and [A records](https://www.godaddy.com/en-in/help/add-or-edit-an-a-record-42546)
- [GoDaddy Node.js Hosting](https://www.godaddy.com/en-in/hosting/nodejs) and [uploading an application](https://www.godaddy.com/en-in/help/upload-my-ai-generated-app-to-nodejs-hosting-42987)
- [GoDaddy cPanel MySQL](https://www.godaddy.com/en-in/help/create-a-mysql-database-in-my-web-hosting-cpanel-16016) and [database hostname](https://www.godaddy.com/en-in/help/find-your-database-hostname-23889)
- [Point an existing domain to Hostinger](https://www.hostinger.com/support/1863967-how-to-point-a-domain-to-hostinger/)
