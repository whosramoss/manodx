<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Session-Id');
header('Access-Control-Allow-Methods: POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
  http_response_code(204);
  exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(['error' => 'POST a JSON-RPC message to this endpoint.']);
  exit;
}

$message = json_decode(file_get_contents('php://input'), true);
if (!is_array($message) || ($message['jsonrpc'] ?? '') !== '2.0' || !isset($message['method'])) {
  http_response_code(400);
  echo json_encode(['jsonrpc' => '2.0', 'id' => null, 'error' => ['code' => -32600, 'message' => 'Invalid Request']]);
  exit;
}

$method = $message['method'];
$id = $message['id'] ?? null;

if ($id === null) {
  http_response_code(202);
  exit;
}

function rpc_result($id, $result) {
  echo json_encode(['jsonrpc' => '2.0', 'id' => $id, 'result' => $result]);
  exit;
}

function rpc_error($id, $code, $text) {
  echo json_encode(['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $text]]);
  exit;
}

function read_public($file) {
  $path = __DIR__ . '/' . $file;
  if (!is_file($path)) {
    return null;
  }
  return file_get_contents($path);
}

$pages = [
  'home' => 'index.md',
  'about' => 'about.md',
  'contact' => 'contact.md',
  'terms' => 'terms.md',
  'llms' => 'llms.txt'
];

if ($method === 'initialize') {
  rpc_result($id, [
    'protocolVersion' => '2025-06-18',
    'capabilities' => [
      'tools' => new stdClass(),
      'resources' => new stdClass()
    ],
    'serverInfo' => [
      'name' => 'manodx',
      'version' => '2.0.0'
    ],
    'instructions' => 'Read-only access to the public manodx site text.'
  ]);
}

if ($method === 'ping') {
  rpc_result($id, new stdClass());
}

if ($method === 'tools/list') {
  rpc_result($id, [
    'tools' => [
      [
        'name' => 'site_overview',
        'description' => 'Return llms.txt for the manodx site.',
        'inputSchema' => ['type' => 'object', 'properties' => new stdClass()]
      ],
      [
        'name' => 'read_page',
        'description' => 'Return one public page as Markdown or text.',
        'inputSchema' => [
          'type' => 'object',
          'properties' => [
            'page' => [
              'type' => 'string',
              'enum' => array_keys($pages)
            ]
          ],
          'required' => ['page']
        ]
      ]
    ]
  ]);
}

if ($method === 'tools/call') {
  $name = $message['params']['name'] ?? '';
  $page = $name === 'site_overview' ? 'llms' : ($message['params']['arguments']['page'] ?? '');
  if ($name !== 'site_overview' && $name !== 'read_page') {
    rpc_error($id, -32602, 'Unknown tool');
  }
  if (!isset($pages[$page])) {
    rpc_error($id, -32602, 'Unknown page');
  }
  $text = read_public($pages[$page]);
  if ($text === null) {
    rpc_error($id, -32000, 'Page is unavailable');
  }
  rpc_result($id, [
    'content' => [['type' => 'text', 'text' => $text]]
  ]);
}

if ($method === 'resources/list') {
  $resources = [];
  foreach ($pages as $name => $file) {
    $resources[] = [
      'uri' => 'manodx://' . $name,
      'name' => $name,
      'mimeType' => str_ends_with($file, '.md') ? 'text/markdown' : 'text/plain'
    ];
  }
  rpc_result($id, ['resources' => $resources]);
}

if ($method === 'resources/read') {
  $uri = $message['params']['uri'] ?? '';
  $name = str_starts_with($uri, 'manodx://') ? substr($uri, 9) : '';
  if (!isset($pages[$name])) {
    rpc_error($id, -32602, 'Unknown resource');
  }
  $text = read_public($pages[$name]);
  if ($text === null) {
    rpc_error($id, -32000, 'Resource is unavailable');
  }
  rpc_result($id, [
    'contents' => [[
      'uri' => $uri,
      'mimeType' => str_ends_with($pages[$name], '.md') ? 'text/markdown' : 'text/plain',
      'text' => $text
    ]]
  ]);
}

rpc_error($id, -32601, 'Method not found');
