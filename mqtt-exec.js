#!/usr/bin/env node

var mqtt = require('mqtt')
  , optimist = require('optimist')
  , util = require('util')
  , exec = require('child_process').exec
  , url = require('url')
  , fs = require('fs')
  , log4js = require('log4js')
  , logger = log4js.getLogger();

var argv = optimist
  .usage('mqtt-exec: receive shell commands on MQTT messages\n \
    Usage: mqtt-exec -h <broker-url>')
  .options('h', {
      describe: 'broker url'
    , default: 'mqtt://localhost:1883'
    , alias: 'broker-url'
  })
  .options('c', {
      describe: 'configFile'
    , default: __dirname + '/config.json'
    , alias: 'configFile'
  })
  .argv;

// Parse url
var mqtt_url = url.parse(process.env.MQTT_BROKER_URL || argv.h);
var auth = (mqtt_url.auth || ':').split(':');

//var configuration = JSON.parse(fs.readFileSync(__dirname+'/config.json').toString());
var configuration = {};
var topics = [];

//Loading config
if (argv.c || argv.configFile) {
    var configFile = argv.c || argv.configFile;
    logger.info("Reading configuration from %s", configFile);
    configuration = JSON.parse(fs.readFileSync(configFile).toString());
}
for(var key in configuration){
    var topic = key;
    topics.push(topic);
}

//Creating the MQTT Client
logger.info("Creating client for: " + mqtt_url.hostname);
var c = mqtt.connect(mqtt_url.href, {
  username: auth[0],
  password: auth[1]
});

c.on('connect', function() {
  logger.info("Subscribe to topics: " + topics);
  c.subscribe(topics);
});

c.on('message', function(topic, message) {
  // Fix: message is a Buffer, convert to string first
  var messageStr = message.toString().replace(/"/g, "\\\"");
  var topicStr = topic.replace(/"/g, "\\\"");
  executeShellCommand(topicStr, messageStr);

  var topic_outgoing = topic.replace(/\/set/g, '');
  console.log("Reporting value back to topic: " + topic_outgoing);
  c.publish(topic_outgoing, message, {retain: true});
});

c.on('error', function(err) {
  logger.error("MQTT connection error: " + err.message);
});

function executeShellCommand(topic, payload) {
    // Fix: add null check
    var commands = configuration[topic];
    if (!commands) {
        logger.warn("No configuration found for topic: " + topic);
        return;
    }
    var command = commands[payload];
    if (!command) {
        logger.warn("No command found for payload: " + payload + " on topic: " + topic);
        return;
    }
    logger.info("Executing command: " + command + " for topic: " + topic + " and payload: " + payload);
    exec(command, puts);
}

function puts(error, stdout, stderr) {
    // Fix: util.puts is deprecated, use console.log
    if (error) {
        logger.error("Exec error: " + error.message);
        return;
    }
    if (stdout) {
        console.log(stdout);
    }
    if (stderr) {
        logger.error("stderr: " + stderr);
    }
    logger.info("Executing done");
}
