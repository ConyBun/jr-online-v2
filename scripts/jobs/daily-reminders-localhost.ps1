param(
  [string]$Secret = $env:JOB_SECRET
)

$uri = "http://localhost:3099/api/jobs/daily-reminders?dryRun=1&detail=1"

if ([string]::IsNullOrWhiteSpace($Secret)) {
  Write-Error "JOB_SECRET is missing. Set environment variable JOB_SECRET or pass -Secret `"your-secret`"."
  exit 1
}

Invoke-RestMethod `
  -Uri $uri `
  -Method POST `
  -Headers @{ "x-job-secret" = $Secret }
