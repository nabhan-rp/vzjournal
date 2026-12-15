<?php

declare(strict_types=1);

/**
 * Ensures the built-in `vzAuth` generic plugin has `enabled = true` at site level
 * once OJS 3.6 tables (`versions` & `plugin_settings`) are installed.
 */

$ojsRoot = dirname(__DIR__);
if (!is_file($ojsRoot . '/tools/bootstrap.php') || !is_file($ojsRoot . '/lib/pkp/includes/bootstrap.php')) {
    exit(0);
}

require_once $ojsRoot . '/tools/bootstrap.php';

use PKP\cliTool\CommandLineTool;
use PKP\core\PKPApplication;
use PKP\plugins\PluginRegistry;

class EnsureVzAuthTool extends CommandLineTool
{
    public function usage(): void
    {
        echo "Usage: {$this->scriptName}\n";
    }

    public function execute()
    {
        $plugin = PluginRegistry::loadPlugin('generic', 'vzAuth');
        if (!$plugin) {
            fwrite(STDERR, "[ensure-vzauth] Unable to load generic/vzAuth plugin.\n");
            exit(1);
        }

        $current = $plugin->getSetting(PKPApplication::SITE_CONTEXT_ID, 'enabled');
        if ($current === null || $current === '') {
            $plugin->updateSetting(PKPApplication::SITE_CONTEXT_ID, 'enabled', true, 'bool');
        }
    }
}

$tool = new EnsureVzAuthTool($argv ?? []);
$tool->execute();
