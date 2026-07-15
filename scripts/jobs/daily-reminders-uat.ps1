param(
  [string]$Secret = $env:JOB_SECRET
)

$uri = "https://smartappce04.scgceramics.com/uat/jronline/api/jobs/daily-reminders"

if ([string]::IsNullOrWhiteSpace($Secret)) {
  Write-Error "JOB_SECRET is missing. Set environment variable JOB_SECRET or pass -Secret `"your-secret`"."
  exit 1
}

Invoke-RestMethod `
  -Uri $uri `
  -Method POST `
  -Headers @{ "x-job-secret" = $Secret }