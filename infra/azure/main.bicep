targetScope = 'resourceGroup'

@description('Short lowercase deployment prefix used in resource names.')
param namePrefix string = 'ragmind'

@description('Azure region for all resources.')
param location string = 'westeurope'

@description('Azure region for Redis. Defaults to location; set separately when a region blocks legacy Azure Cache for Redis creation.')
param redisLocation string = location

@description('Owned production root domain. The deployment uses api.<rootDomain> and app.<rootDomain>.')
param rootDomain string

@description('Optional public API base URL. Defaults to https://api.<rootDomain>; use the Container Apps default FQDN when no custom domain is bound.')
param publicApiBaseUrl string = ''

@description('Optional public web origin used for CORS. Defaults to https://app.<rootDomain>; use the Container Apps default FQDN when no custom domain is bound.')
param publicWebOrigin string = ''

@description('Backend image to run after it has been pushed to ACR.')
param apiImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'

@description('Frontend image to run after it has been pushed to ACR.')
param webImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'

@description('PostgreSQL administrator username.')
param postgresAdminLogin string = 'ragmindadmin'

@allowed(['Disabled', 'SameZone', 'ZoneRedundant'])
@description('Enable PostgreSQL HA only in an eligible region and approved capacity tier.')
param postgresHighAvailability string = 'Disabled'

@description('General Purpose SKU used when PostgreSQL HA is enabled.')
param postgresHaSku string = 'Standard_D2s_v3'

@secure()
@description('PostgreSQL administrator password.')
param postgresAdminPassword string

@secure()
@description('Strong JWT signing key for production.')
param authJwtSecretKey string

@secure()
@description('Platform admin password for production bootstrap/login.')
param authAdminPassword string

@secure()
@description('Fernet key used to encrypt Telegram bot tokens.')
param botTokenEncryptionKey string

@secure()
@description('Groq API key used by the default production LLM provider.')
param groqApiKey string

@secure()
@description('Cohere API key used by the default production embedding provider.')
param cohereApiKey string

@secure()
@description('Brevo API key used by the default production SMTP provider.')
param brevoApiKey string

@secure()
@description('Gemini API key used by the Gemini provider.')
param geminiApiKey string

@secure()
@description('Google Client ID for OAuth.')
param googleClientId string

@description('Platform owner username promoted after login.')
param platformOwnerUsername string = ''

@description('Default LLM provider for production runtime config/env.')
param llmProvider string = 'groq-llama-3.3-70b-versatile'

@description('Default embedding provider for production runtime config/env.')
param embeddingProvider string = 'cohere'

@description('Explicit fallback model for transient LLM failure. Set with an approved provider and credentials.')
param llmFallbackProvider string = ''

@description('Preferred model when the request does not explicitly select one.')
param llmEconomyProvider string = ''

@secure()
@description('Optional shared secret for a separately deployed WhatsApp bridge.')
param whatsappWebhookSecret string = ''

@description('Private endpoint of a separately deployed WhatsApp bridge.')
param whatsappBridgeUrl string = ''

@description('Default answer max token cap.')
param answerMaxTokens int = 1024

@description('Maximum API replicas.')
param apiMaxReplicas int = 3

@description('Maximum worker replicas.')
param workerMaxReplicas int = 3

var normalizedPrefix = toLower(replace(namePrefix, '_', '-'))
var uniqueSuffix = uniqueString(resourceGroup().id, normalizedPrefix)
var placeholderApi = apiImage == 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'
var apiHostName = 'api.${rootDomain}'
var webHostName = rootDomain
var acrName = take(toLower(replace('${normalizedPrefix}${uniqueSuffix}acr', '-', '')), 50)
var storageName = take(toLower(replace('${normalizedPrefix}${uniqueSuffix}st', '-', '')), 24)
var environmentName = '${normalizedPrefix}-aca-env'
var logAnalyticsName = '${normalizedPrefix}-logs'
var postgresName = '${normalizedPrefix}-pg-${uniqueSuffix}'
var postgresDatabaseName = 'ragmind'
var redisName = '${normalizedPrefix}-redis-${uniqueSuffix}'
var apiAppName = '${normalizedPrefix}-api'
var workerAppName = '${normalizedPrefix}-worker'
var schedulerAppName = '${normalizedPrefix}-scheduler'
var webAppName = '${normalizedPrefix}-web'
var uploadsShareName = 'uploads'
var defaultApiBaseUrl = 'https://${apiHostName}'
var defaultWebOrigin = 'https://${webHostName}'
var effectivePublicApiBaseUrl = empty(publicApiBaseUrl) ? defaultApiBaseUrl : publicApiBaseUrl
var effectivePublicWebOrigin = empty(publicWebOrigin) ? defaultWebOrigin : publicWebOrigin

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: logAnalyticsName
  location: location
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
  }
}

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: acrName
  location: location
  sku: {
    name: 'Basic'
  }
  properties: {
    // TODO: Switch to adminUserEnabled: false and use managed identity (AcrPull role assignment)
    // for Container Apps registry access. Requires updating azure-deploy.ps1 which currently
    // uses 'az acr login --name' with admin credentials.
    adminUserEnabled: true
  }
}

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
  }
}

resource fileService 'Microsoft.Storage/storageAccounts/fileServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource uploadsShare 'Microsoft.Storage/storageAccounts/fileServices/shares@2023-05-01' = {
  parent: fileService
  name: uploadsShareName
  properties: {
    shareQuota: 100
  }
}

resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2023-12-01-preview' = {
  name: postgresName
  location: location
  sku: {
    name: postgresHighAvailability == 'Disabled' ? 'Standard_B1ms' : postgresHaSku
    tier: postgresHighAvailability == 'Disabled' ? 'Burstable' : 'GeneralPurpose'
  }
  properties: {
    version: '16'
    administratorLogin: postgresAdminLogin
    administratorLoginPassword: postgresAdminPassword
    storage: {
      storageSizeGB: 32
    }
    backup: {
      backupRetentionDays: 7
      geoRedundantBackup: 'Enabled'
    }
    highAvailability: {
      mode: postgresHighAvailability
    }
    network: {
      // TODO: Switch to 'Disabled' and use VNet integration or Private Endpoints for production
      // hardening. Currently kept as 'Enabled' because Container Apps connect over the public
      // endpoint and no VNet/Private Endpoint is configured in this template.
      publicNetworkAccess: 'Enabled'
    }
  }
}

resource postgresDatabase 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2023-12-01-preview' = {
  parent: postgres
  name: postgresDatabaseName
  properties: {
    charset: 'UTF8'
    collation: 'en_US.utf8'
  }
}

resource postgresAllowAzure 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2023-12-01-preview' = {
  parent: postgres
  name: 'AllowAzureServices'
  properties: {
    startIpAddress: '0.0.0.0'
    endIpAddress: '0.0.0.0'
  }
}

resource postgresVectorExtension 'Microsoft.DBforPostgreSQL/flexibleServers/configurations@2023-12-01-preview' = {
  parent: postgres
  name: 'azure.extensions'
  properties: {
    value: 'VECTOR'
    source: 'user-override'
  }
}

resource redisApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: redisName
  location: location
  properties: {
    managedEnvironmentId: acaEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: false
        targetPort: 6379
        transport: 'tcp'
      }
    }
    template: {
      containers: [
        {
          name: 'redis'
          image: 'redis:7-alpine'
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: 1
      }
    }
  }
}

resource acaEnvironment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: environmentName
  location: location
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logs.properties.customerId
        sharedKey: logs.listKeys().primarySharedKey
      }
    }
  }
}

resource uploadsMount 'Microsoft.App/managedEnvironments/storages@2024-03-01' = {
  parent: acaEnvironment
  name: 'uploads'
  properties: {
    azureFile: {
      accountName: storage.name
      accountKey: storage.listKeys().keys[0].value
      shareName: uploadsShare.name
      accessMode: 'ReadWrite'
    }
  }
}

var acrCredentials = registry.listCredentials()
var databaseUrl = 'postgresql+asyncpg://${postgresAdminLogin}:${uriComponent(postgresAdminPassword)}@${postgres.properties.fullyQualifiedDomainName}:5432/${postgresDatabaseName}?ssl=require'
var redisCeleryUrl = 'redis://${redisApp.properties.configuration.ingress.fqdn}:6379/0'
var corsOrigins = '["${effectivePublicWebOrigin}"]'
var publicWebhookBaseUrl = effectivePublicApiBaseUrl

var backendSecrets = concat([
  {
    name: 'acr-password'
    value: acrCredentials.passwords[0].value
  }
  {
    name: 'database-url'
    value: databaseUrl
  }
  {
    name: 'celery-broker-url'
    value: redisCeleryUrl
  }
  {
    name: 'celery-result-backend'
    value: redisCeleryUrl
  }
  {
    name: 'auth-jwt-secret-key'
    value: authJwtSecretKey
  }
  {
    name: 'auth-admin-password'
    value: authAdminPassword
  }
  {
    name: 'bot-token-encryption-key'
    value: botTokenEncryptionKey
  }
  {
    name: 'groq-api-key'
    value: groqApiKey
  }
  {
    name: 'cohere-api-key'
    value: cohereApiKey
  }
  {
    name: 'google-client-id'
    value: googleClientId
  }
  {
    name: 'brevo-api-key'
    value: brevoApiKey
  }
  {
    name: 'gemini-api-key'
    value: geminiApiKey
  }
], empty(whatsappWebhookSecret) ? [] : [
  {
    name: 'whatsapp-webhook-secret'
    value: whatsappWebhookSecret
  }
])

var commonBackendEnv = concat([
  {
    name: 'ENVIRONMENT'
    value: 'production'
  }
  {
    name: 'LLM_FALLBACK_PROVIDER'
    value: llmFallbackProvider
  }
  {
    name: 'LLM_ECONOMY_PROVIDER'
    value: llmEconomyProvider
  }
  {
    name: 'DATABASE_URL'
    secretRef: 'database-url'
  }
  {
    name: 'CELERY_BROKER_URL'
    secretRef: 'celery-broker-url'
  }
  {
    name: 'CELERY_RESULT_BACKEND'
    secretRef: 'celery-result-backend'
  }
  {
    name: 'AUTH_JWT_SECRET_KEY'
    secretRef: 'auth-jwt-secret-key'
  }
  {
    name: 'AUTH_ADMIN_PASSWORD'
    secretRef: 'auth-admin-password'
  }
  {
    name: 'BOT_TOKEN_ENCRYPTION_KEY'
    secretRef: 'bot-token-encryption-key'
  }
  {
    name: 'GROQ_API_KEY'
    secretRef: 'groq-api-key'
  }
  {
    name: 'COHERE_API_KEY'
    secretRef: 'cohere-api-key'
  }
  {
    name: 'GOOGLE_CLIENT_ID'
    secretRef: 'google-client-id'
  }
  {
    name: 'BREVO_API_KEY'
    secretRef: 'brevo-api-key'
  }
  {
    name: 'GEMINI_API_KEY'
    secretRef: 'gemini-api-key'
  }
  {
    name: 'LLM_PROVIDER'
    value: llmProvider
  }
  {
    name: 'EMBEDDING_PROVIDER'
    value: embeddingProvider
  }
  {
    name: 'VECTOR_DB_PROVIDER'
    value: 'pgvector'
  }
  {
    name: 'PUBLIC_WEBHOOK_BASE_URL'
    value: publicWebhookBaseUrl
  }
  {
    name: 'TELEGRAM_WEBHOOK_REQUIRE_SECRET_HEADER'
    value: 'true'
  }
  {
    name: 'TELEGRAM_RATE_LIMIT_REDIS_URL'
    secretRef: 'celery-result-backend'
  }
  {
    name: 'CORS_ORIGINS'
    value: corsOrigins
  }
  {
    name: 'ANSWER_MAX_TOKENS'
    value: string(answerMaxTokens)
  }
  {
    name: 'RAGMIND_SHARED_CONFIG_DIR'
    value: '/app/uploads/config'
  }
  {
    name: 'UPLOAD_DIR'
    value: '/app/uploads'
  }
  {
    name: 'PLATFORM_OWNER_USERNAME'
    value: platformOwnerUsername
  }
  {
    name: 'TELEGRAM_OUTBOX_POLL_INTERVAL_SECONDS'
    value: '2'
  }
  {
    name: 'TELEGRAM_OUTBOX_MAX_DELIVERY_ATTEMPTS'
    value: '3'
  }
  {
    name: 'TELEGRAM_OUTBOX_CLAIM_TIMEOUT_SECONDS'
    value: '120'
  }
  {
    name: 'TELEGRAM_OUTBOX_RETRY_BASE_SECONDS'
    value: '30'
  }
  {
    name: 'TELEGRAM_OUTBOX_RETRY_MAX_SECONDS'
    value: '900'
  }
  {
    name: 'TELEGRAM_RAW_PAYLOAD_CLEANUP_INTERVAL_SECONDS'
    value: '21600'
  }
  {
    name: 'TELEGRAM_REPLY_GENERATION_CLAIM_TIMEOUT_SECONDS'
    value: '600'
  }
  {
    name: 'PROMETHEUS_BASE_URL'
    value: ''
  }
  {
    name: 'GRAFANA_PUBLIC_URL'
    value: ''
  }
  {
    name: 'GRAFANA_INTERNAL_URL'
    value: ''
  }
  {
    name: 'GRAFANA_EMBED_ENABLED'
    value: 'false'
  }
], empty(whatsappWebhookSecret) ? [] : [
  {
    name: 'WHATSAPP_WEBHOOK_SECRET'
    secretRef: 'whatsapp-webhook-secret'
  }
], empty(whatsappBridgeUrl) ? [] : [
  {
    name: 'WHATSAPP_BRIDGE_URL'
    value: whatsappBridgeUrl
  }
])

resource apiApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: apiAppName
  location: location
  properties: {
    managedEnvironmentId: acaEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      secrets: backendSecrets
      registries: [
        {
          server: registry.properties.loginServer
          username: acrCredentials.username
          passwordSecretRef: 'acr-password'
        }
      ]
      ingress: {
        external: true
        targetPort: placeholderApi ? 80 : 8000
        transport: 'auto'
        allowInsecure: false
      }
    }
    template: {
      containers: [
        {
          name: 'api'
          image: apiImage
          env: commonBackendEnv
          probes: placeholderApi ? [] : [
            {
              type: 'Startup'
              httpGet: { path: '/health/live', port: 8000 }
              periodSeconds: 5
              failureThreshold: 36
            }
            {
              type: 'Liveness'
              httpGet: { path: '/health/live', port: 8000 }
              periodSeconds: 15
            }
            {
              type: 'Readiness'
              httpGet: { path: '/health', port: 8000 }
              periodSeconds: 10
              timeoutSeconds: 6
            }
          ]
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          volumeMounts: [
            {
              volumeName: 'uploads'
              mountPath: '/app/uploads'
            }
          ]
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: apiMaxReplicas
      }
      volumes: [
        {
          name: 'uploads'
          storageType: 'AzureFile'
          storageName: uploadsMount.name
        }
      ]
    }
  }
  dependsOn: [
    uploadsMount
    postgresDatabase
    postgresAllowAzure
    postgresVectorExtension
  ]
}

resource workerApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: workerAppName
  location: location
  properties: {
    managedEnvironmentId: acaEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      secrets: backendSecrets
      registries: [
        {
          server: registry.properties.loginServer
          username: acrCredentials.username
          passwordSecretRef: 'acr-password'
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'worker'
          image: apiImage
          command: [
            'celery'
            '-A'
            'backend.celery_app'
            'worker'
            '--loglevel=info'
            '-Q'
            'default,file_processing'
          ]
          env: commonBackendEnv
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          volumeMounts: [
            {
              volumeName: 'uploads'
              mountPath: '/app/uploads'
            }
          ]
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: workerMaxReplicas
        rules: [for queueName in ['default', 'file_processing']: {
          name: replace(queueName, '_', '-')
          custom: {
            type: 'redis'
            metadata: {
              address: '${redisApp.properties.configuration.ingress.fqdn}:6379'
              databaseIndex: '0'
              listName: queueName
              listLength: '20'
            }
          }
        }]
      }
      volumes: [
        {
          name: 'uploads'
          storageType: 'AzureFile'
          storageName: uploadsMount.name
        }
      ]
    }
  }
  dependsOn: [
    uploadsMount
    postgresDatabase
    postgresAllowAzure
    postgresVectorExtension
  ]
}

resource schedulerApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: schedulerAppName
  location: location
  properties: {
    managedEnvironmentId: acaEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      secrets: backendSecrets
      registries: [
        {
          server: registry.properties.loginServer
          username: acrCredentials.username
          passwordSecretRef: 'acr-password'
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'scheduler'
          image: apiImage
          command: [
            'celery'
            '-A'
            'backend.celery_app'
            'beat'
            '--loglevel=info'
            '--schedule=/app/uploads/celerybeat-schedule'
          ]
          env: commonBackendEnv
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          volumeMounts: [
            {
              volumeName: 'uploads'
              mountPath: '/app/uploads'
            }
          ]
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: 1
      }
      volumes: [
        {
          name: 'uploads'
          storageType: 'AzureFile'
          storageName: uploadsMount.name
        }
      ]
    }
  }
  dependsOn: [
    uploadsMount
    postgresDatabase
    postgresAllowAzure
    postgresVectorExtension
  ]
}

resource webApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: webAppName
  location: location
  properties: {
    managedEnvironmentId: acaEnvironment.id
    configuration: {
      activeRevisionsMode: 'Single'
      secrets: [
        {
          name: 'acr-password'
          value: acrCredentials.passwords[0].value
        }
      ]
      registries: [
        {
          server: registry.properties.loginServer
          username: acrCredentials.username
          passwordSecretRef: 'acr-password'
        }
      ]
      ingress: {
        external: true
        targetPort: 3001
        transport: 'auto'
        allowInsecure: false
      }
    }
    template: {
      containers: [
        {
          name: 'web'
          image: webImage
          env: [
            {
              name: 'NEXT_PUBLIC_API_BASE_URL'
              value: publicWebhookBaseUrl
            }
          ]
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: 3
      }
    }
  }
}

output acrLoginServer string = registry.properties.loginServer
output containerAppEnvironmentName string = acaEnvironment.name
output apiAppName string = apiApp.name
output webAppName string = webApp.name
output workerAppName string = workerApp.name
output schedulerAppName string = schedulerApp.name
output apiDefaultFqdn string = apiApp.properties.configuration.ingress.fqdn
output webDefaultFqdn string = webApp.properties.configuration.ingress.fqdn
output apiCustomHostName string = apiHostName
output webCustomHostName string = webHostName
output publicWebhookBaseUrl string = publicWebhookBaseUrl
output effectiveWebOrigin string = effectivePublicWebOrigin
