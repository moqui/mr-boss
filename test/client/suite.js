// Focused client regressions and one golden-path walk per app; other walks belong in test/acceptance/client.
suite(
    [
        "NotesResponses",
        "PageImport",
        "VaultLock",
        "VaultHome",
        "ProjectsPlanningResponses",
        "ProjectsDiffState",
        "ProjectsTimeAsync",
        "ProjectsResourcesAsync",
        "ProjectsGitPush",
        "AccountingReceivablesWalk",
        "AccountingQuickClose",
        "ProgressAsync",
        "SchedulesSearch",
        "ProductsWalk",
        "ProductsVariantResponses",
        "WarehouseReceivingWalk",
        "ManufacturingWorkOrdersWalk",
        "PurchasingOrdersWalk",
        "CustomerServiceCasesWalk",
        "CommerceThemesWalk",
        "InsightsDashboardsWalk",
        "AdminUsersWalk",
        "AdminAreaPanels",
        "InvitationFactor",
        "PeopleHireWalk",
        "MaintenanceWorkOrdersWalk",
        "SalesPipelineWalk",
        "SalesNewCard",
        "MarketingBookmarks",
        "MarketingSendWalk"
    ],
    {
        server: {
            components: ["mr-boss"],
            specs: [
                "AccountingClientFixtures",
                "InsightsClientFixtures",
                "AdminClientFixtures",
                "MarketingClientFixtures",
                "SalesClientFixtures",
                "ProjectsClientFixtures"
            ],
            conf: "conf/MoquiDevConf.xml",
            // the walks that send (invoices, reminders, the close) keep their mail in the capture (docs/Build-Test.md)
            properties: {moqui_conf__email_client__capture_sends: "true"}
        }
    }
)
