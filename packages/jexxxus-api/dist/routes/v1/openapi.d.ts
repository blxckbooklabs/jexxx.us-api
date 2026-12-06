/**
 * OpenAPI 3.1.0 machine-readable specification for JEXXXUS | API.
 * Served publicly at GET /api/v1/openapi.json for external AI clients,
 * MCP bridges, and SDK generators.
 */
export declare function getOpenApiSpecPayload(): Promise<{
    openapi: string;
    info: {
        title: string;
        version: string;
        description: string;
    };
    servers: {
        url: string;
        description: string;
    }[];
    components: {
        securitySchemes: {
            ClerkBearerAuth: {
                type: string;
                scheme: string;
                bearerFormat: string;
                description: string;
            };
        };
    };
    paths: {
        "/health": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/openapi.json": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/account/schema": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/account/me": {
            get: {
                summary: string;
                security: {
                    ClerkBearerAuth: any[];
                }[];
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/account/summary": {
            get: {
                summary: string;
                security: {
                    ClerkBearerAuth: any[];
                }[];
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/account/export": {
            get: {
                summary: string;
                security: {
                    ClerkBearerAuth: any[];
                }[];
                parameters: ({
                    name: string;
                    in: string;
                    schema: {
                        type: string;
                        enum: string[];
                    };
                } | {
                    name: string;
                    in: string;
                    schema: {
                        type: string;
                        enum?: undefined;
                    };
                })[];
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/account/query": {
            post: {
                summary: string;
                security: {
                    ClerkBearerAuth: any[];
                }[];
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/account/sync": {
            post: {
                summary: string;
                security: {
                    ClerkBearerAuth: any[];
                }[];
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/tools/schema": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/tools/execute": {
            post: {
                summary: string;
                security: {
                    ClerkBearerAuth: any[];
                }[];
                requestBody: {
                    required: boolean;
                    content: {
                        "application/json": {
                            schema: {
                                type: string;
                                required: string[];
                                properties: {
                                    tool: {
                                        type: string;
                                        enum: string[];
                                    };
                                    args: {
                                        type: string;
                                    };
                                    confirm: {
                                        type: string;
                                    };
                                };
                            };
                        };
                    };
                };
                responses: {
                    "200": {
                        description: string;
                    };
                    "428": {
                        description: string;
                    };
                    "429": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/bible/catalog": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/tv/videos": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/tv/catalog": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/tv/trending": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/tv/categories": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/tv/revalidate": {
            post: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/veil/articles": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/veil/revalidate": {
            post: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/music/catalog": {
            get: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/music/revalidate": {
            post: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
        "/api/v1/tts": {
            post: {
                summary: string;
                responses: {
                    "200": {
                        description: string;
                    };
                };
            };
        };
    };
}>;
