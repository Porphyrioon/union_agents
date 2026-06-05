export type ToolName = 'read_file' | 'write_file' | 'edit_file' | 'delete_file' | 'list_dir' | 'run_command' | 'search_files' | 'create_dir';
export declare const TOOL_DEFINITIONS: ({
    type: "function";
    function: {
        name: string;
        description: string;
        parameters: {
            type: string;
            properties: {
                path: {
                    type: string;
                    description: string;
                };
                content?: undefined;
                old_str?: undefined;
                new_str?: undefined;
                command?: undefined;
                cwd?: undefined;
                timeout?: undefined;
                pattern?: undefined;
            };
            required: string[];
        };
    };
} | {
    type: "function";
    function: {
        name: string;
        description: string;
        parameters: {
            type: string;
            properties: {
                path: {
                    type: string;
                    description: string;
                };
                content: {
                    type: string;
                    description: string;
                };
                old_str?: undefined;
                new_str?: undefined;
                command?: undefined;
                cwd?: undefined;
                timeout?: undefined;
                pattern?: undefined;
            };
            required: string[];
        };
    };
} | {
    type: "function";
    function: {
        name: string;
        description: string;
        parameters: {
            type: string;
            properties: {
                path: {
                    type: string;
                    description: string;
                };
                old_str: {
                    type: string;
                    description: string;
                };
                new_str: {
                    type: string;
                    description: string;
                };
                content?: undefined;
                command?: undefined;
                cwd?: undefined;
                timeout?: undefined;
                pattern?: undefined;
            };
            required: string[];
        };
    };
} | {
    type: "function";
    function: {
        name: string;
        description: string;
        parameters: {
            type: string;
            properties: {
                command: {
                    type: string;
                    description: string;
                };
                cwd: {
                    type: string;
                    description: string;
                };
                timeout: {
                    type: string;
                    description: string;
                };
                path?: undefined;
                content?: undefined;
                old_str?: undefined;
                new_str?: undefined;
                pattern?: undefined;
            };
            required: string[];
        };
    };
} | {
    type: "function";
    function: {
        name: string;
        description: string;
        parameters: {
            type: string;
            properties: {
                pattern: {
                    type: string;
                    description: string;
                };
                path: {
                    type: string;
                    description: string;
                };
                content?: undefined;
                old_str?: undefined;
                new_str?: undefined;
                command?: undefined;
                cwd?: undefined;
                timeout?: undefined;
            };
            required: string[];
        };
    };
})[];
