/*
 * GJS notification helper for Linux systems whose libnotify is older than
 * 0.8 (so notify-send has no -A action support) but that ship gjs, as GNOME
 * Shell installations do.
 *
 * A single D-Bus connection sends org.freedesktop.Notifications.Notify and
 * listens for ActionInvoked on that same connection. This matters because
 * GNOME Shell sends ActionInvoked unicast to the unique name that called
 * Notify; a separate monitor process would never receive it.
 *
 * Input arrives through the minimal child environment:
 *   DSH_NOTIFY_APP_NAME, DSH_NOTIFY_ICON, DSH_NOTIFY_TITLE, DSH_NOTIFY_BODY,
 *   DSH_NOTIFY_ACTION, DSH_NOTIFY_URGENCY (critical | normal)
 *
 * On a default-action click it prints `default` to stdout and exits 0. On
 * dismissal it exits 0 without output; on failure it writes stderr and exits 1.
 */

const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;

const DEST = 'org.freedesktop.Notifications';
const OBJECT_PATH = '/org/freedesktop/Notifications';
const INTERFACE = 'org.freedesktop.Notifications';

const appName = GLib.getenv('DSH_NOTIFY_APP_NAME') || 'DSH';
const icon = GLib.getenv('DSH_NOTIFY_ICON') || '';
const title = GLib.getenv('DSH_NOTIFY_TITLE') || 'DSH';
const body = GLib.getenv('DSH_NOTIFY_BODY') || '';
const actionLabel = GLib.getenv('DSH_NOTIFY_ACTION') || '';
const urgency = GLib.getenv('DSH_NOTIFY_URGENCY') === 'critical' ? 2 : 1;

function fail(message) {
  printerr('dsh-task-notifier gjs helper: ' + String(message));
  imports.system.exit(1);
}

let connection;
try {
  connection = Gio.bus_get_sync(Gio.BusType.SESSION, null);
} catch (error) {
  fail(error);
}
if (!connection) fail('no session bus');

let notificationId = null;
let earlyAction = null;
let finished = false;
let actionSubscription = 0;
let closedSubscription = 0;
const loop = new GLib.MainLoop(null, false);

function finish() {
  if (finished) return;
  finished = true;
  if (actionSubscription) {
    connection.signal_unsubscribe(actionSubscription);
    actionSubscription = 0;
  }
  if (closedSubscription) {
    connection.signal_unsubscribe(closedSubscription);
    closedSubscription = 0;
  }
  loop.quit();
}

function handleAction(actionId, action) {
  if (notificationId === null) {
    earlyAction = action;
    return;
  }
  if (actionId !== notificationId) return;
  if (action === 'default') print('default');
  finish();
}

// Subscribe before Notify so a very fast click cannot race the subscription.
actionSubscription = connection.signal_subscribe(
  DEST,
  INTERFACE,
  'ActionInvoked',
  OBJECT_PATH,
  null,
  Gio.DBusSignalFlags.NONE,
  function(_connection, _sender, _path, _interface, _signal, parameters) {
    const values = parameters.deepUnpack();
    handleAction(values[0], values[1]);
  }
);
closedSubscription = connection.signal_subscribe(
  DEST,
  INTERFACE,
  'NotificationClosed',
  OBJECT_PATH,
  null,
  Gio.DBusSignalFlags.NONE,
  function(_connection, _sender, _path, _interface, _signal, parameters) {
    const values = parameters.deepUnpack();
    if (notificationId !== null && values[0] === notificationId) finish();
  }
);

const actions = actionLabel ? ['default', actionLabel] : [];
const hints = { urgency: new GLib.Variant('y', urgency) };
let reply;
try {
  reply = connection.call_sync(
    DEST,
    OBJECT_PATH,
    INTERFACE,
    'Notify',
    new GLib.Variant('(susssasa{sv}i)', [appName, 0, icon, title, body, actions, hints, -1]),
    new GLib.VariantType('(u)'),
    Gio.DBusCallFlags.NONE,
    5000,
    null
  );
} catch (error) {
  fail(error);
}
notificationId = reply.deepUnpack()[0];

if (!actionLabel) {
  imports.system.exit(0);
} else if (earlyAction === 'default') {
  print('default');
  imports.system.exit(0);
}
loop.run();
