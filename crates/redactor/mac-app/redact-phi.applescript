#!/usr/bin/osascript

# Required parameters:
# @raycast.schemaVersion 1
# @raycast.title Redact PHI
# @raycast.mode silent

# Optional parameters:
# @raycast.packageName Intus
# @raycast.icon 🔒
# @raycast.description Replace the selected PHI with a Redaction link that only Intus staff can open.

use AppleScript version "2.4"
use framework "Foundation"
use framework "AppKit"
use scripting additions

-- Where Redactions are sent. Override without editing this file:
--   defaults write care.intus.redact baseUrl https://example.vercel.app
property defaultBaseUrl : "https://apps.intus.care"
property keychainService : "care.intus.redact"
-- Browsers that can report the address of the front tab.
property chromiumBrowsers : {"Google Chrome", "Arc", "Microsoft Edge", "Brave Browser"}
property signInSeconds : 180

on run
	set savedClipboard to saveClipboard()
	try
		redact()
	on error message
		notify(message)
	end try
	restoreClipboard(savedClipboard)
end run

on redact()
	waitForModifierKeysUp()
	tell application "System Events"
		set appName to name of first application process whose frontmost is true
	end tell

	set selectedText to copySelection()
	if selectedText is "" then error "Select the text to redact first."

	-- The Context is read before anything is replaced, without touching the selection.
	set windowTitle to frontWindowTitle(appName)
	set address to browserAddress(appName)
	set contextText to focusedFieldText(appName)
	if contextText is "" then set contextText to selectedText

	set context to current application's NSMutableDictionary's dictionary()
	context's setObject:contextText forKey:"text"
	context's setObject:appName forKey:"app"
	if windowTitle is not "" then context's setObject:windowTitle forKey:"title"
	if address is not "" then context's setObject:address forKey:"address"
	set body to current application's NSDictionary's dictionaryWithObjects:{selectedText, context} forKeys:{"text", "context"}

	set token to storedToken()
	if token is "" then set token to signIn(appName)
	set reply to send("/phi", body, token)
	if (status of reply) is 401 then
		-- The stored token expired or was revoked.
		set token to signIn(appName)
		set reply to send("/phi", body, token)
	end if
	if (status of reply) is not 201 then error "Could not redact (server said " & (status of reply) & "). Nothing was changed."
	set link to ((json of reply)'s objectForKey:"link")
	if link is missing value then error "Could not redact. Nothing was changed."

	-- Only now, with a link in hand, is the selection replaced.
	setClipboardText(link as text)
	tell application "System Events" to keystroke "v" using command down
	delay 0.3
end redact

-- Selection and Context ------------------------------------------------------

on copySelection()
	set pasteboard to current application's NSPasteboard's generalPasteboard()
	pasteboard's clearContents()
	set countBefore to pasteboard's changeCount()
	tell application "System Events" to keystroke "c" using command down
	repeat 20 times
		if (pasteboard's changeCount()) is not countBefore then exit repeat
		delay 0.05
	end repeat
	set copied to pasteboard's stringForType:(current application's NSPasteboardTypeString)
	if copied is missing value then return ""
	return copied as text
end copySelection

on frontWindowTitle(appName)
	try
		tell application "System Events" to return (name of (first window of application process appName whose value of attribute "AXMain" is true)) as text
	on error
		return ""
	end try
end frontWindowTitle

on browserAddress(appName)
	try
		if appName is "Safari" then
			return (run script "tell application \"Safari\" to return URL of front document") as text
		else if chromiumBrowsers contains appName then
			return (run script "tell application \"" & appName & "\" to return URL of active tab of front window") as text
		end if
	end try
	-- Firefox and every other app: the Context is the app name and window title.
	return ""
end browserAddress

on focusedFieldText(appName)
	try
		tell application "System Events"
			set field to value of attribute "AXFocusedUIElement" of application process appName
			set fieldText to value of attribute "AXValue" of field
		end tell
		if fieldText is missing value then return ""
		return fieldText as text
	on error
		return ""
	end try
end focusedFieldText

-- The hotkey's own modifier keys would turn Cmd+C into Cmd+Shift+C.
on waitForModifierKeysUp()
	repeat 40 times
		set flags to (current application's NSEvent's modifierFlags()) as integer
		if (flags div 131072) mod 16 is 0 then return
		delay 0.05
	end repeat
end waitForModifierKeysUp

-- Clipboard ------------------------------------------------------------------

on saveClipboard()
	set saved to current application's NSMutableArray's array()
	set pasteboard to current application's NSPasteboard's generalPasteboard()
	set theItems to pasteboard's pasteboardItems()
	if theItems is missing value then return saved
	repeat with anItem in theItems
		set copy_ to current application's NSPasteboardItem's new()
		repeat with aType in anItem's types()
			set theData to (anItem's dataForType:aType)
			if theData is not missing value then (copy_'s setData:theData forType:aType)
		end repeat
		(saved's addObject:copy_)
	end repeat
	return saved
end saveClipboard

on restoreClipboard(saved)
	set pasteboard to current application's NSPasteboard's generalPasteboard()
	pasteboard's clearContents()
	if (saved's |count|()) > 0 then pasteboard's writeObjects:saved
end restoreClipboard

on setClipboardText(theText)
	set pasteboard to current application's NSPasteboard's generalPasteboard()
	pasteboard's clearContents()
	pasteboard's setString:theText forType:(current application's NSPasteboardTypeString)
end setClipboardText

-- Sign-in --------------------------------------------------------------------

on storedToken()
	try
		return do shell script "/usr/bin/security find-generic-password -s " & quoted form of keychainService & " -a " & quoted form of baseUrl() & " -w"
	on error
		return ""
	end try
end storedToken

-- The command goes to `security -i` on standard input, so the token never
-- appears in the process list.
on storeToken(token)
	set command to "add-generic-password -U -s \"" & keychainService & "\" -a \"" & baseUrl() & "\" -w \"" & token & "\"" & linefeed
	set outcome to pipeTo("/usr/bin/security", {"-i"}, command)
	if (exitStatus of outcome) is not 0 then error "Could not save the sign-in to the Keychain."
end storeToken

-- Opens the sign-in page with a one-time code, then waits for the browser to approve it.
on signIn(appName)
	set started to send("/phi/api/device/sign-ins", missing value, "")
	if (status of started) is not 201 then error "Could not start sign-in. Nothing was changed."
	set secret to ((json of started)'s objectForKey:"secret")
	set signInUrl to ((json of started)'s objectForKey:"url") as text
	set code to ((json of started)'s objectForKey:"code") as text
	notify("Sign in to redact. Approve code " & code & " in your browser, then press the hotkey again if nothing happens.")
	do shell script "/usr/bin/open " & quoted form of signInUrl

	set poll to current application's NSDictionary's dictionaryWithObject:secret forKey:"secret"
	repeat (signInSeconds div 2) times
		delay 2
		set reply to send("/phi/api/device/tokens", poll, "")
		if (status of reply) is 200 then
			set token to ((json of reply)'s objectForKey:"token") as text
			storeToken(token)
			-- Sign-in left the browser in front. The link must be pasted over the
			-- selection, which is still in the app the hotkey was pressed in.
			tell application appName to activate
			delay 0.6
			return token
		else if (status of reply) is not 202 then
			exit repeat
		end if
	end repeat
	error "Sign-in was not completed. Nothing was changed."
end signIn

-- HTTP -----------------------------------------------------------------------

on baseUrl()
	set configured to (current application's NSUserDefaults's alloc()'s initWithSuiteName:"care.intus.redact")'s stringForKey:"baseUrl"
	if configured is missing value then return defaultBaseUrl
	return configured as text
end baseUrl

-- POSTs JSON with curl. The request, token included, goes to curl on standard
-- input as a config file, so neither PHI nor the token appears in the process list.
on send(path, body, token)
	set config to "url = \"" & baseUrl() & path & "\"" & linefeed & "request = \"POST\"" & linefeed & "silent" & linefeed & "max-time = 20" & linefeed & "write-out = \"\\n%{http_code}\"" & linefeed
	if token is not "" then set config to config & "header = \"Authorization: Bearer " & token & "\"" & linefeed
	if body is not missing value then
		set jsonData to current application's NSJSONSerialization's dataWithJSONObject:body options:0 |error|:(missing value)
		set jsonText to current application's NSString's alloc()'s initWithData:jsonData encoding:(current application's NSUTF8StringEncoding)
		set jsonText to jsonText's stringByReplacingOccurrencesOfString:"\\" withString:"\\\\"
		set jsonText to jsonText's stringByReplacingOccurrencesOfString:"\"" withString:"\\\""
		set config to config & "header = \"Content-Type: application/json\"" & linefeed & "data-binary = \"" & (jsonText as text) & "\"" & linefeed
	end if

	set outcome to pipeTo("/usr/bin/curl", {"--config", "-"}, config)
	if (exitStatus of outcome) is not 0 then error "The redaction server could not be reached. Nothing was changed."
	set outData to output of outcome

	set output to (current application's NSString's alloc()'s initWithData:outData encoding:(current application's NSUTF8StringEncoding))
	set split to output's rangeOfString:linefeed options:(current application's NSBackwardsSearch)
	set statusCode to ((output's substringFromIndex:((split's location) + 1)) as text) as integer
	set bodyData to (output's substringToIndex:(split's location))'s dataUsingEncoding:(current application's NSUTF8StringEncoding)
	set parsed to current application's NSJSONSerialization's JSONObjectWithData:bodyData options:0 |error|:(missing value)
	if parsed is missing value then set parsed to current application's NSDictionary's dictionary()
	return {status:statusCode, json:parsed}
end send

-- Runs a program with the given text on its standard input.
on pipeTo(launchPath, arguments, input)
	set task to current application's NSTask's new()
	task's setLaunchPath:launchPath
	task's setArguments:arguments
	set inPipe to current application's NSPipe's pipe()
	set outPipe to current application's NSPipe's pipe()
	task's setStandardInput:inPipe
	task's setStandardOutput:outPipe
	task's setStandardError:(current application's NSFileHandle's fileHandleWithNullDevice())
	task's |launch|()
	set inputData to (current application's NSString's stringWithString:input)'s dataUsingEncoding:(current application's NSUTF8StringEncoding)
	inPipe's fileHandleForWriting()'s writeData:inputData
	inPipe's fileHandleForWriting()'s closeFile()
	set outData to outPipe's fileHandleForReading()'s readDataToEndOfFile()
	task's waitUntilExit()
	return {exitStatus:(task's terminationStatus()) as integer, output:outData}
end pipeTo

on notify(message)
	display notification message with title "Redact PHI"
end notify
