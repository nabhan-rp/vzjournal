<?php

/**
 * @file plugins/generic/vzAuth/index.php
 * Wrapper for VZ Ecosystem OIDC / Auth0 SSO plugin (`accounts.vz.gay` / future `*.isnu.me`).
 */

require_once __DIR__ . '/VzAuthPlugin.php';

return new \APP\plugins\generic\vzAuth\VzAuthPlugin();
